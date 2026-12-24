import type { BrowserContext } from "@playwright/test";

export interface GoogleAccount {
  sub: string;
  email: string;
  name?: string;
}

const TOKEN_URL = "http://127.0.0.1:5055/test/google-token";

// Draws a button like Google's own script does. Clicking it hands over the token.
const googleScript = (credential: string) => `
  let options;
  window.google = {
    accounts: {
      id: {
        initialize(given) {
          if (options) console.error("Google allows this only once per page load");
          options = given;
        },
        renderButton(parent, { width }) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = "Continue with Google";
          button.style.cssText = "height: 40px; background: #fff; color: #111; width: " + width + "px";
          button.onclick = () => options.callback({ credential: ${JSON.stringify(credential)} });
          parent.append(button);
        },
      },
    },
  };`;

/** Stands in for Google in all pages of a browser. The test backend signs the token. */
export const standInForGoogle = async (context: BrowserContext, account?: GoogleAccount) => {
  const answer = await context.request.post(TOKEN_URL, { data: account ?? {} });
  const { credential } = await answer.json();

  await context.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: googleScript(credential) }),
  );
};
