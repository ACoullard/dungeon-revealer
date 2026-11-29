import * as React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ConfirmationDialogOptions = {
  header: React.ReactNode;
  body: React.ReactNode;
  onConfirm: () => void;
  cancelButtonText?: React.ReactNode;
  confirmButtonText?: React.ReactNode;
};

export const useConfirmationDialog = () => {
  const [options, setOptions] =
    React.useState<ConfirmationDialogOptions | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);

  const node = options ? (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{options.header}</AlertDialogTitle>
          <AlertDialogDescription>{options.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            {options.cancelButtonText ?? "Cancel"}
          </AlertDialogCancel>
          <AlertDialogAction onClick={options.onConfirm}>
            {options.confirmButtonText ?? "Confirm"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null;

  const show = React.useCallback((options: ConfirmationDialogOptions) => {
    setOptions(options);
    setIsOpen(true);
  }, []);

  return [node, show] as const;
};
