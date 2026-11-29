import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

export const ImageLightBoxModal = (props: {
  src: string;
  title?: string;
  close: () => void;
}): React.ReactElement => (
  <Dialog
    open
    onOpenChange={(open) => {
      if (!open) {
        props.close();
      }
    }}
  >
    <DialogContent className="w-auto max-w-[90vw] border-0 bg-transparent p-0 shadow-none sm:max-w-[90vw]">
      <DialogTitle className="sr-only">{props.title ?? "Image"}</DialogTitle>
      <DialogDescription className="sr-only">
        Full size preview.
      </DialogDescription>
      <img
        src={props.src}
        alt={props.title ?? ""}
        className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain"
      />
    </DialogContent>
  </Dialog>
);
