import http from "node:http";

/** Local bytes for Playwright so the real download code runs without Hugging Face. */
export async function startModelDownloadServer(): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = http.createServer((request, response) => {
    const body = Buffer.from(`emk-http-model ${request.url ?? ""}`);
    response.statusCode = 200;
    response.setHeader("content-length", String(body.length));
    response.end(body);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (address == null || typeof address === "string") {
    server.close();
    throw new Error("Model download fixture server has no port");
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
    }),
  };
}
