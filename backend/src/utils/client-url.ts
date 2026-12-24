/** Address of the website, exactly as browsers send it in the `Origin` header. */
export const getClientUrl = () =>
  (process.env.CLIENT_URL || "http://localhost:8080").replace(/\/+$/, "");
