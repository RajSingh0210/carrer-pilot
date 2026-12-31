import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { VerifyEmail } from "@/components/auth/verify-email";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { DeleteAccountForm } from "@/components/settings/delete-account-form";
import { VerificationNotice } from "@/components/settings/verification-notice";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.location.hash = "";
});

const noContent = () => new Response(null, { status: 204 });
const failWith = (status: number, code: string, message: string, fields?: object) => new Response(JSON.stringify({ error: { code, message, fields } }), { status });
const callOf = (index: number) => {
  const [path, init] = fetchMock.mock.calls[index] ?? [];
  return { path, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

describe("ForgotPasswordForm", () => {
  it("does not say whether the account exists", async () => {
    fetchMock.mockResolvedValue(noContent());
    render(<ForgotPasswordForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If ada@example.com has an account");
  });

  it("explains when the site cannot send email", async () => {
    fetchMock.mockResolvedValue(failWith(503, "EMAIL_NOT_CONFIGURED", "This site can't send email yet."));
    render(<ForgotPasswordForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("can't send email");
  });
});

describe("ResetPasswordForm", () => {
  const submit = async () => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("New password"), "a different password");
    await user.click(screen.getByRole("button", { name: "Save password" }));
  };

  it("sends the token from the link and opens the dashboard", async () => {
    window.location.hash = "#abc";
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<ResetPasswordForm />);
    await submit();
    expect(callOf(0)).toEqual({ path: "/api/v1/account/password/reset", body: { token: "abc", password: "a different password" } });
    expect(router.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("offers a new link when this one is used up or incomplete", async () => {
    window.location.hash = "#abc";
    fetchMock.mockResolvedValue(failWith(400, "LINK_INVALID", "Expired"));
    const { unmount } = render(<ResetPasswordForm />);
    await submit();
    expect(await screen.findByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
    unmount();
    window.location.hash = "";
    render(<ResetPasswordForm />);
    expect(screen.getByRole("link", { name: "Request a new link" })).toBeInTheDocument();
  });
});

describe("email verification", () => {
  it("waits for a click before using the link", async () => {
    window.location.hash = "#abc";
    fetchMock.mockResolvedValue(noContent());
    render(<VerifyEmail />);
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("status")).toHaveTextContent("verified");
    expect(callOf(0).body).toEqual({ token: "abc" });
  });

  it("can send a new link", async () => {
    fetchMock.mockResolvedValue(noContent());
    render(<VerificationNotice email="ada@example.com" />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Send a new link" }));
    expect(await screen.findByText(/new link is on its way/)).toBeInTheDocument();
  });
});

describe("settings forms", () => {
  it("puts a wrong current password on its field", async () => {
    const message = "That's not your current password.";
    fetchMock.mockResolvedValue(failWith(400, "VALIDATION_ERROR", message, { currentPassword: [message] }));
    render(<ChangePasswordForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Current password"), "wrong");
    await user.type(screen.getByLabelText("New password"), "a different password");
    await user.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(screen.getByLabelText("Current password")).toHaveAccessibleDescription(message));
  });

  it("deletes only after the password, and never on cancel", async () => {
    render(<DeleteAccountForm />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Delete account…" }));
    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete account…" }));
    await user.click(screen.getByRole("button", { name: "Delete my account for good" }));
    expect(await screen.findByText("Enter your password")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
