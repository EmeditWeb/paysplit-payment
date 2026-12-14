type Box = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };
type Side = "above" | "below" | "left" | "right";

const margin = 8;
const gap = 12;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, value));

export function guidePlacement(target: Box, card: Size, viewport: Size, mobile: boolean) {
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const centerX = target.left + target.width / 2;
  const centerY = target.top + target.height / 2;
  const candidates: { side: Side; left: number; top: number; space: number }[] = [
    {
      side: "below",
      left: centerX - card.width / 2,
      top: bottom + gap,
      space: viewport.height - bottom - gap - card.height,
    },
    {
      side: "above",
      left: centerX - card.width / 2,
      top: target.top - card.height - gap,
      space: target.top - card.height - gap,
    },
    {
      side: "right",
      left: right + gap,
      top: centerY - card.height / 2,
      space: viewport.width - right - gap - card.width,
    },
    {
      side: "left",
      left: target.left - card.width - gap,
      top: centerY - card.height / 2,
      space: target.left - card.width - gap,
    },
  ];
  const choices = mobile ? candidates.slice(0, 2) : candidates;
  const chosen =
    choices.find(({ space }) => space >= margin) ??
    choices.reduce((best, candidate) => (candidate.space > best.space ? candidate : best));
  const left = clamp(chosen.left, margin, viewport.width - card.width - margin);
  const top = clamp(chosen.top, margin, viewport.height - card.height - margin);
  const vertical = chosen.side === "above" || chosen.side === "below";
  return {
    left,
    top,
    side: chosen.side,
    arrow: vertical ? clamp(centerX - left, 16, card.width - 16) : clamp(centerY - top, 16, card.height - 16),
  };
}

export function guideHighlight(target: Box, viewport: Size): Box {
  const padding = 4;
  const left = clamp(target.left - padding, 0, viewport.width);
  const top = clamp(target.top - padding, 0, viewport.height);
  return {
    left,
    top,
    width: clamp(target.left + target.width + padding, left, viewport.width) - left,
    height: clamp(target.top + target.height + padding, top, viewport.height) - top,
  };
}
