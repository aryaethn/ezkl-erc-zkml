import { useState } from "react";
import { buttonClass } from "../../shared/ui/buttonStyles";

type DropZoneProps = { onFiles: (files: File[]) => void };

// Two ways in (decision K2): drag and drop, or a real file input for keyboard
// and screen-reader users, who cannot drag.
export function DropZone({ onFiles }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);

  return (
    <div
      // preventDefault on dragover means "dropping is allowed here". Without it
      // the browser handles the drop itself: it navigates away to open the file.
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onFiles([...event.dataTransfer.files]);
      }}
      className={`space-y-3 rounded-xl border-2 border-dashed p-8 text-center ${
        dragging ? "border-accent bg-surface-sunken" : "border-line"
      }`}
    >
      <p>Drop your EZKL files here</p>
      <p className="text-sm text-fg-muted">or</p>
      {/* The <input> is visually hidden but still focusable; the label around
          it is what you see. has-focus-visible: shows the focus ring on it. */}
      <label
        className={`${buttonClass("primary")} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}
      >
        Choose files
        <input
          type="file"
          multiple
          className="sr-only"
          onChange={(event) => {
            onFiles([...(event.target.files ?? [])]);
            // Reset, so choosing the same file again still fires onChange.
            event.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
