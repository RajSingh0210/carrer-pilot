import type { Resume, ResumeResponse } from "@careerpilot/shared-types";
import { analyseResumeSchema, confirmResumeSchema } from "@careerpilot/validation";
import { Router, type RequestHandler, type Response } from "express";
import multer from "multer";
import { createUserLimiter } from "../../middleware/rate-limit";
import { getAuth } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { fileRejected, MAX_RESUME_BYTES } from "./extract-pdf-text";
import { confirmResume, deleteResume, getResume, requestSuggestions, uploadResume } from "./resume.service";

// Kept in memory and never written to disk, so there is no file path to attack or clean up.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES, files: 1, fields: 0, parts: 1 },
}).single("resume");

const receiveFile: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(
        fileRejected(
          error.code === "LIMIT_FILE_SIZE" ? "That file is larger than 5 MB. Upload a smaller PDF." : "Upload one PDF file.",
        ),
      );
      return;
    }
    next(error ? fileRejected("The upload was interrupted. Try again.") : undefined);
  });
};

const send = (res: Response, resume: Resume | null, status = 200): void => {
  const body: ResumeResponse = { resume };
  res.status(status).json(body);
};

export const createResumeRouter = (): Router => {
  const router = Router();
  const uploadLimiter = createUserLimiter(20);
  const analysisLimiter = createUserLimiter(20);

  router.get("/resume", async (req, res) => send(res, await getResume(getAuth(req).user.id)));

  router.post("/resume", uploadLimiter, receiveFile, async (req, res) => {
    if (!req.file) throw fileRejected("Choose a PDF to upload.");
    const file = { name: req.file.originalname, content: req.file.buffer };
    send(res, await uploadResume(getAuth(req).user.id, file), 201);
  });

  router.delete("/resume", async (req, res) => {
    await deleteResume(getAuth(req).user.id);
    res.status(204).end();
  });

  router.post("/analyse", analysisLimiter, async (req, res) => {
    const { method } = parseBody(analyseResumeSchema, req.body);
    send(res, await requestSuggestions(getAuth(req).user.id, method));
  });

  router.post("/resume/confirm", async (req, res) => {
    send(res, await confirmResume(getAuth(req).user.id, parseBody(confirmResumeSchema, req.body)));
  });

  return router;
};
