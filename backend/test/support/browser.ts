import { apiUrl } from "./app.js";

export const PASSWORD = "correct horse battery";

/** Answers have many shapes, and a wrong one fails its test anyway. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

interface Answer {
  status: number;
  headers: Headers;
  text: string;
  message?: string;
  code?: string;
  details?: Json;
  data?: Json;
}

const EXPIRED = /Expires=Thu, 01 Jan 1970/;

let count = 0;

/** One visitor's browser: has its own address and keeps cookies like a real one. */
export class Browser {
  readonly cookies = new Map<string, string>();

  /** The `Set-Cookie` headers of the last answer. */
  setCookies: string[] = [];

  constructor(public address = `visitor-${++count}`) {}

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(apiUrl + path, {
      method,
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": this.address,
        cookie: [...this.cookies].map((pair) => pair.join("=")).join("; "),
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });

    this.keepCookies(response);

    const text = await response.text();
    const { status } = response;
    // Express itself answers for an unknown route, with a web page.
    const answer = text.startsWith("{") ? JSON.parse(text) : {};

    return { ...answer, status, headers: response.headers, text } as Answer;
  }

  get(path: string, headers?: Record<string, string>) {
    return this.send("GET", path, undefined, headers);
  }

  post(path: string, body: unknown = {}, headers?: Record<string, string>) {
    return this.send("POST", path, body, headers);
  }

  /** The signed-in user as the website sees it, or null. */
  async user() {
    return (await this.get("/auth/me")).data.user;
  }

  private keepCookies(response: Response) {
    this.setCookies = response.headers.getSetCookie();

    for (const cookie of this.setCookies) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie) as RegExpExecArray;

      if (value && !EXPIRED.test(cookie)) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
  }
}

export const statusesOf = (answers: Answer[]) => answers.map(({ status }) => status);

/** Sends the same request again and again, one after the other. */
export const repeat = async (times: number, send: (index: number) => Promise<Answer>) => {
  const statuses: number[] = [];

  for (let index = 0; index < times; index++) statuses.push((await send(index)).status);

  return statuses;
};

/** A visitor who has just created an account. */
export const signUp = async (email: string, { password = PASSWORD, name = "Asha" } = {}) => {
  const browser = new Browser();
  const { status, text } = await browser.post("/auth/register", { name, email, password });

  if (status !== 201) throw new Error(`Could not register ${email}: ${text}`);

  return browser;
};
