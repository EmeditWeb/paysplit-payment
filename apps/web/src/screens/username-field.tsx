import { Button, Input } from "@paysplit/ui";
import { useState } from "react";
import { useProfileIdentity } from "./profile-identity";
import { focus } from "./shared";

/** The date a locked username opens again, as the server worked it out. */
export const usernameDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });

export const usernameRule = "Usernames can be changed once every 6 months.";

/**
 * The username box. Until the member has a username, it offers free ones that fill the box when pressed. While a
 * recent change is waiting out its 6 months, the box can't be edited and says when it opens again.
 */
export function UsernameField({ error, id }: { error?: string | undefined; id?: string }) {
  const { username = "", usernameSuggestions = [], usernameChangeableAt } = useProfileIdentity();
  const [value, setValue] = useState(username);
  if (usernameChangeableAt)
    return (
      <Input
        id={id}
        label="Username"
        name="username"
        value={username}
        startAdornment="@"
        readOnly
        hint={`You can change it again on ${usernameDate(usernameChangeableAt)}. ${usernameRule}`}
      />
    );
  return (
    <div className="grid content-start gap-2">
      <Input
        id={id}
        label="Username"
        name="username"
        value={value}
        onChange={(event) => setValue(event.currentTarget.value.replace(/^@+/, ""))}
        startAdornment="@"
        placeholder="Choose a username"
        hint={`3 to 20 letters, numbers or underscores. ${usernameRule}`}
        error={error}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
      />
      {!username && usernameSuggestions.length ? (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Suggested usernames</legend>
          {usernameSuggestions.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={value === name}
              onClick={() => setValue(name)}
              className={`min-h-11 rounded-full border px-3 text-sm ${value === name ? "border-primary-600 bg-primary-50 text-primary-700" : "border-border bg-surface"} ${focus}`}
            >
              @{name}
            </button>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

/**
 * What a phone shows when Username is tapped: the username and the 6-month rule first, and the box only after
 * "Change username", so a tap never lands straight in the form.
 */
export function UsernameSummary({ onChange }: { onChange: () => void }) {
  const { username, usernameChangeableAt } = useProfileIdentity();
  return (
    <div className="grid gap-4 rounded-[20px] border border-border bg-surface p-4">
      <div className="grid gap-1">
        <span className="text-sm text-field-hint">Your username</span>
        <span className="text-lg font-semibold text-primary-700 [overflow-wrap:anywhere]">@{username}</span>
      </div>
      <p className="rounded-xl bg-primary-50 p-3 text-sm text-primary-700">
        {usernameChangeableAt
          ? `You changed it recently. You can change it again on ${usernameDate(usernameChangeableAt)}.`
          : `${usernameRule} Once you change it, the next change has to wait 6 months.`}
      </p>
      <Button variant="outline" disabled={!!usernameChangeableAt} onClick={onChange}>
        Change username
      </Button>
    </div>
  );
}
