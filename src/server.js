import express from "express";
import { sortTicket } from "./classifier.js";

const PORT = Number(process.env.PORT || 7900);
const app = express();

app.use(express.json({ limit: "64kb" }));

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.post("/sort-ticket", (request, response) => {
  try {
    response.json(sortTicket(request.body));
  } catch (error) {
    response.status(error.statusCode || 500).json({ error: error.message || "Internal server error." });
  }
});

app.use((_request, response) => {
  response.status(404).json({ error: "Not found." });
});

app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Request body must be valid JSON." });
    return;
  }
  response.status(error.statusCode || 500).json({ error: error.message || "Internal server error." });
});

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`CRM Ticket Sorter listening on port ${PORT}`);
  });
}

export default app;
