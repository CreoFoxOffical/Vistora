import { useState, useEffect } from "react";
import { applyMerchant, merchantProfile } from "./orders";
export function JoinSeller() {
  const [profile, setProfile] =
    useState<Awaited<ReturnType<typeof merchantProfile>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    merchantProfile()
      .then(setProfile)
      .catch(() => setMessage("Unable to retrieve application."));
  }, []);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          merchantProfile()
            .then(setProfile)
            .catch(() => setMessage("Check account access."));
      }}
    >
      <summary className="cursor-pointer font-semibold">
        Become a seller
      </summary>
      {message && <p role="alert">{message}</p>}
      {profile && (
        <>
          <p>Application: {profile.state}</p>
          <p>{profile.note}</p>
          {!profile.verified ? (
            <p>Verify your email to apply.</p>
          ) : (
            ["Not submitted", "Changes required"].includes(profile.state) && (
              <form
                className="checkout"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    setMessage(
                      await applyMerchant(new FormData(e.currentTarget)),
                    );
                    setProfile(await merchantProfile());
                  } catch {
                    setMessage("Check your application and try again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <p>
                  Demo registration. Use fictional business details.
                  Applications require a separate review.
                </p>
                <label>
                  Store name
                  <input
                    required
                    name="shop"
                    defaultValue={profile.name}
                    maxLength={80}
                  />
                </label>
                <label>
                  Contact phone
                  <input
                    required
                    name="contact"
                    defaultValue={profile.contact}
                    pattern="[0-9]{10}"
                  />
                </label>
                <label>
                  Pickup address
                  <input
                    required
                    name="pickup"
                    defaultValue={profile.pickup}
                    minLength={5}
                    maxLength={250}
                  />
                </label>
                <label>
                  Pickup PIN
                  <input
                    required
                    name="pin"
                    pattern="[1-9][0-9]{5}"
                    defaultValue={profile.pin}
                  />
                </label>
                <label>
                  Business registration reference
                  <input
                    required
                    name="registration"
                    maxLength={60}
                    defaultValue={profile.registration}
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Submit application
                </button>
              </form>
            )
          )}
        </>
      )}
    </details>
  );
}
