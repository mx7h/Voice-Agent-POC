// "Continue with Google", drawn by Google's own script. It hands over a signed token that says who
// the visitor is; the backend checks it.

interface GoogleIdentity {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

const SCRIPT_URL = "https://accounts.google.com/gsi/client";

let loading: Promise<GoogleIdentity> | undefined;
let isInitialized = false;
let onCredential: (credential: string) => void = () => {};

// Loaded only when someone opens the sign-in dialog, so Google does not hear of other visitors.
const loadGoogle = () => {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error("Google sign-in could not be loaded"));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
};

export async function showGoogleButton(
  parent: HTMLElement,
  clientId: string,
  handler: (credential: string) => void,
) {
  const google = await loadGoogle();
  onCredential = handler;

  // Google allows this once per page load.
  if (!isInitialized) {
    google.initialize({
      client_id: clientId,
      callback: ({ credential }) => onCredential(credential),
    });
    isInitialized = true;
  }

  parent.replaceChildren();
  google.renderButton(parent, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "continue_with",
    logo_alignment: "center",
    // Google accepts 200 to 400 pixels.
    width: Math.min(400, Math.max(200, Math.floor(parent.clientWidth))),
  });
}
