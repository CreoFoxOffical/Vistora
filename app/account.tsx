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
