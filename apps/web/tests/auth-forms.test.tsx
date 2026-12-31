import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/login-form";
import { RegisterForm } from "@/components/auth/register-form";
import { LogoutButton } from "@/components/layout/logout-button";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const fillLogin = async () => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(screen.getByRole("button", { name: "Log in" }));
};

describe("LoginForm", () => {
  it("posts the credentials and opens the dashboard", async () => {
    fetchMock.mockResolvedValue(json(200, { user: {} }));
    render(<LoginForm />);
    await fillLogin();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/auth/login");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "ada@example.com", password: "correct horse" });
    expect(router.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("shows the API's message and lets the user retry", async () => {
    fetchMock.mockResolvedValue(json(401, { error: { code: "INVALID_CREDENTIALS", message: "No match." } }));
    render(<LoginForm />);
    await fillLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("No match.");
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("explains when the API is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LoginForm />);
    await fillLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach CareerPilot");
  });
});

describe("RegisterForm", () => {
  it("validates before calling the API", async () => {
    render(<RegisterForm />);
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("puts a taken email on the email field", async () => {
    const message = "An account with this email already exists.";
    fetchMock.mockResolvedValue(json(409, { error: { code: "EMAIL_TAKEN", message, fields: { email: [message] } } }));
    render(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Full name"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(message);
  });
});

describe("LogoutButton", () => {
  it("returns to the login page", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    render(<LogoutButton />);
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(router.replace).toHaveBeenCalledWith("/login");
  });

  it("stays put and says so when logging out fails", async () => {
    fetchMock.mockResolvedValue(new Response("Internal Server Error", { status: 500 }));
    render(<LogoutButton />);
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
