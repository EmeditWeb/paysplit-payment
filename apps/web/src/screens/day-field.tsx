import { Input, Modal } from "@paysplit/ui";
import { useState } from "react";

const days = Array.from({ length: 31 }, (_, index) => index + 1);

/** A day of the month, picked from a grid instead of typed. */
export function DayField({
  name,
  label,
  initial = "",
  required,
  error,
}: {
  name: string;
  label: string;
  initial?: string | undefined;
  required: boolean;
  error?: string | undefined;
}) {
  const [day, setDay] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Input
        name={name}
        data-guide-anchor={name === "payday" ? "salary-payday" : undefined}
        label={label}
        value={day}
        placeholder="Choose a day"
        hint="Any day from 1 to 31. In shorter months we use the last day."
        error={error}
        required={required}
        readOnly
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          setOpen(true);
        }}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Choose your payday"
        description="The day of the month your salary usually arrives."
        width={400}
        className="max-md:top-auto"
      >
        <div className="grid grid-cols-7 gap-1">
          {days.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`Day ${value}`}
              aria-pressed={day === String(value)}
              onClick={() => {
                setDay(String(value));
                setOpen(false);
              }}
              className="grid min-h-11 place-items-center rounded-sm text-sm tabular-nums hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600 aria-pressed:bg-primary-600 aria-pressed:font-semibold aria-pressed:text-on-primary"
            >
              {value}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
