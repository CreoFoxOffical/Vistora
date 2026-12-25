import { useEffect } from "react";
import { sendCode, confirmCode, verifiedCustomer } from "./orders";
import { useState } from "react";
import { authenticate, signOut } from "./orders";
export function Account({
  email,
  changed,
}: {
  email: string;
  changed: () => Promise<void>;
}) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (email)
    return (
      <>
        <p>{email}</p>
        <Verification key={email} changed={changed} />
        <button
          onClick={async () => {
            await signOut();
            await changed();
          }}
        >
          Sign out
        </button>
      </>
    );
  return (
    <form
      className="checkout"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          const message = await authenticate(new FormData(e.currentTarget));
          if (message) setError(message);
          else {
            setRegister(false);
            await changed();
          }
        } catch {
          setError("Unable to access your account. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        type="hidden"
        name="mode"
        value={register ? "register" : "login"}
      />
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          autoComplete={register ? "new-password" : "current-password"}
          minLength={10}
          required
        />
      </label>
      {register && (
        <p>
          Use at least 10 characters. Guest orders and your bag will transfer to
          this account.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {register ? "Register" : "Sign in"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
      >
        {register ? "Already registered? Sign in" : "Create account"}
      </button>
    </form>
  );
}

function Verification({ changed }: { changed: () => Promise<void> }) {
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    verifiedCustomer()
      .then((email) => setStatus(email ? "verified" : "new"))
      .catch(() => setMessage("Could not check email status."));
  }, []);
  if (status === "verified") return <p>Email verified</p>;
  async function submit(code?: string) {
    setBusy(true);
    try {
      if (code === undefined) {
        const error = await sendCode();
        setMessage(
          error ||
            "Check your inbox for a six-digit code. It expires in 10 minutes.",
        );
        if (!error) setStatus("sent");
      } else if (await confirmCode(code)) {
        setStatus("verified");
        await changed();
      } else
        setMessage(
          "Invalid or expired code. Check your inbox or request a new code.",
        );
    } catch {
      setMessage("Verification unavailable. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      {message && <p role="status">{message}</p>}
      {status === "sent" && (
        <form
          className="checkout"
          onSubmit={(e) => {
            e.preventDefault();
            submit(String(new FormData(e.currentTarget).get("code")));
          }}
        >
          <label>
            Verification code
            <input
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </label>
          <button disabled={busy} className="primary">
            Confirm code
          </button>
        </form>
      )}
      <button disabled={busy || status === "loading"} onClick={() => submit()}>
        {status === "sent" ? "Resend code" : "Verify email"}
      </button>
    </div>
  );
}
