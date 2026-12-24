import toast from "react-hot-toast";
import { getErrorMessage, isLoginEnded } from "@/lib/errors";

export const toastError = (error: unknown, fallback: string) => {
  // The sign-in dialog says so already.
  if (!isLoginEnded(error)) toast.error(getErrorMessage(error, fallback));
};
