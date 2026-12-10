import { Input } from "@paysplit/ui";
import { useState } from "react";
import { useProfileIdentity } from "./profile-identity";
import { focus } from "./shared";

/** The username box. Until the member has a username, it offers free ones that fill the box when pressed. */
export function UsernameField({ error, id }: { error?: string | undefined; id?: string }) {
  const { username = "", usernameSuggestions = [] } = useProfileIdentity();
  const [value, setValue] = useState(username);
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
        hint="3 to 20 letters, numbers or underscores"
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
