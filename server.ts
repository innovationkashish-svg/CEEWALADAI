import os from "os";
import { createApiApp } from "./lib/api-app.js";

async function startServer() {
  const app = await createApiApp();
  const PORT = Number(process.env.PORT ?? 3002);
  const HOST = process.env.HOST ?? "127.0.0.1";

  app.listen(PORT, HOST, () => {
    const interfaces = Object.values(os.networkInterfaces())
      .flat()
      .filter((details): details is NonNullable<typeof details> => Boolean(details))
      .filter((details) => details.family === "IPv4" && !details.internal)
      .map((details) => `http://${details.address}:${PORT}`);

    console.log(`✅ Backend Server Running`);
    console.log(`Local:   http://localhost:${PORT}`);
    if (interfaces.length > 0) {
      console.log(`Network: ${interfaces[0]}`);
    }
  });
}

startServer().catch((error) => {
  console.error(error);
  process.exit(1);
});

