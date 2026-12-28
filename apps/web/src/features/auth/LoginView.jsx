import React, { useState, useEffect } from "react";
import { Orbit, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "./AuthContext.jsx";
import { Pill, Status, StatusIndicator, StatusLabel } from "../../components/kibo-ui/index.js";

export function LoginView({ onSwitchToRegister, invitePreview }) {
  const { login, signInWithOAuth, resetPassword, signOutFailed, logout } = useAuth();
  const [email, setEmail] = useState(() => invitePreview?.email || "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState(null);

  // Forgot password state
  const [viewMode, setViewMode] = useState("login"); // "login" | "forgotPassword"
  const [resetEmail, setResetEmail] = useState(() => invitePreview?.email || "");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState(null);

  useEffect(() => {
    if (invitePreview?.email && !email) {
      setEmail(invitePreview.email);
    }
  }, [invitePreview?.email, email]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Please provide both email and password.");
      return;
    }

    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || "Login failed. Please verify your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetError(null);

    if (!resetEmail) {
      setResetError("Please provide an email address.");
      return;
    }

    setResetLoading(true);
    try {
      if (resetPassword) {
        await resetPassword(resetEmail);
      }
      setResetSent(true);
    } catch (err) {
      setResetError(err.message || "Failed to send password reset link. Please try again.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleOAuth = async (provider) => {
    setError(null);
    setOauthLoading(true);
    try {
      await signInWithOAuth(provider);
    } catch (err) {
      setError(err.message || `Failed to sign in with ${provider}`);
      setOauthLoading(false);
    }
  };

  return (
    <div className="auth-page min-h-screen bg-background flex flex-col justify-center items-center p-4 selection:bg-accent/30">
      <div className="w-full max-w-sm">
        {/* Orbital Brand Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm mb-3">
            <Orbit className="w-5 h-5 text-accent" />
          </div>
          <h1 className="text-lg font-medium tracking-tight text-text-primary">
            {viewMode === "forgotPassword" ? "Reset password" : "Sign in to Orbital"}
          </h1>
          <p className="text-xs text-text-muted mt-1 text-center">
            {viewMode === "forgotPassword"
              ? "Enter your email to receive password reset instructions."
              : "Enter your credentials to access your workspace."}
          </p>
        </div>

        {signOutFailed && (
          <div role="alert" className="mb-4 space-y-3 rounded-lg border border-border bg-surface p-4 text-xs">
            <p className="text-text-secondary">
              Sign-out did not finish because the server could not be reached. Reloading this page could sign you
              back in.
            </p>
            <button
              type="button"
              onClick={logout}
              className="h-8 rounded-md border border-border px-3 font-medium text-text-primary transition-colors duration-150 ease-out hover:bg-surface-hover"
            >
              Finish signing out
            </button>
          </div>
        )}

        {/* Card */}
        <div className="bg-surface border border-border rounded-lg p-6 shadow-sm">
          {viewMode === "forgotPassword" ? (
            <div>
              {resetError && (
                <Status status="danger" className="mb-4 w-full justify-start px-3 py-2 whitespace-normal">
                  <StatusIndicator />
                  <StatusLabel>{resetError}</StatusLabel>
                </Status>
              )}

              {resetSent ? (
                <div className="space-y-4">
                  <div className="p-3 rounded-md bg-surface-active/50 border border-border text-xs space-y-2">
                    <Status status="completed" className="bg-transparent border-0 p-0">
                      <StatusIndicator />
                      <StatusLabel className="font-medium text-text-primary">
                        Password reset instructions sent
                      </StatusLabel>
                    </Status>
                    <p className="text-[11px] text-text-muted">
                      If an account exists for{" "}
                      <span className="font-mono text-text-primary">{resetEmail}</span>, you will
                      receive an email with instructions to reset your password.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("login");
                      setResetSent(false);
                      setResetError(null);
                    }}
                    className="w-full h-9 rounded-md bg-surface hover:bg-surface-hover text-text-primary border border-border text-xs font-medium flex items-center justify-center transition-colors"
                  >
                    Back to sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label
                      className="block text-xs font-medium text-text-secondary mb-1.5"
                      htmlFor="reset-email"
                    >
                      Email address
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {resetLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending instructions...</span>
                      </>
                    ) : (
                      <span>Send reset link</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("login");
                      setResetError(null);
                    }}
                    className="w-full h-9 rounded-md bg-transparent hover:bg-surface-hover text-text-secondary hover:text-text-primary text-xs font-medium flex items-center justify-center transition-colors"
                  >
                    Back to sign in
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div>
              {invitePreview?.workspace?.name && (
                <div className="mb-4 p-3 rounded-md bg-surface-active/60 border border-border text-xs space-y-1.5">
                  <Pill variant="accent" className="text-[11px]">
                    Invited to {invitePreview.workspace.name}
                  </Pill>
                  <p className="text-[11px] text-text-muted">
                    Sign in to your account to automatically join this workspace.
                  </p>
                </div>
              )}

              {error && (
                <Status status="danger" className="mb-4 w-full justify-start px-3 py-2 whitespace-normal">
                  <StatusIndicator />
                  <StatusLabel>{error}</StatusLabel>
                </Status>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                    htmlFor="login-email"
                  >
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      className="block text-xs font-medium text-text-secondary"
                      htmlFor="login-password"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("forgotPassword");
                        setResetEmail(email || invitePreview?.email || "");
                        setError(null);
                        setResetError(null);
                        setResetSent(false);
                      }}
                      className="text-xs text-text-muted hover:text-accent font-medium transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || oauthLoading}
                  className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-on-accent text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>

              {/* Social OAuth Dividers */}
              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-surface px-2 text-text-muted text-[11px]">
                    Or continue with
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOAuth("github")}
                  disabled={loading || oauthLoading}
                  className="py-2 px-4 rounded-md border border-border bg-background hover:bg-surface-hover text-text-primary text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                  <span>GitHub</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOAuth("google")}
                  disabled={loading || oauthLoading}
                  className="py-2 px-4 rounded-md border border-border bg-background hover:bg-surface-hover text-text-primary text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Google</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Switch to Register */}
        {viewMode === "login" && (
          <div className="mt-5 text-center text-xs text-text-secondary">
            Don&apos;t have an account?{" "}
            <button
              onClick={onSwitchToRegister}
              className="text-accent hover:text-accent-hover font-medium underline underline-offset-4"
            >
              Create account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default LoginView;
