import { focus } from "./shared";

export function ProfilePhotoButton({
  uploading,
  hasPhoto,
  onClick,
}: {
  uploading: boolean;
  hasPhoto: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`paysplit-press inline-flex min-h-12 items-center rounded-sm text-xs font-medium text-primary-700 hover:text-primary-800 disabled:opacity-50 ${focus}`}
      disabled={uploading}
      onClick={onClick}
    >
      {uploading ? "Uploading photo..." : hasPhoto ? "Change photo" : "Add photo"}
    </button>
  );
}
