const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Shows a figure whose digits roll to their new value when it changes, like an odometer.
 * The first paint already shows the right digits, so it only moves when a live update changes the figure.
 * Characters are matched from the right, so units stay under units when the figure gains a digit.
 * Screen readers get the plain text once; people who ask for less motion get an instant change.
 */
export function RollingNumber({ value }: { value: string }) {
  const chars = [...value];
  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">
        {chars.map((char, index) => {
          const place = chars.length - index;
          const digit = digits.indexOf(char);
          if (digit < 0) return <span key={`c${place}`}>{char}</span>;
          return (
            <span key={`d${place}`} className="inline-block h-[1lh] overflow-hidden align-top">
              <span
                className="flex flex-col transition-transform duration-700 ease-out motion-reduce:transition-none"
                style={{ transform: `translateY(-${digit * 10}%)` }}
              >
                {digits.map((d) => (
                  <span key={d} className="h-[1lh]">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
