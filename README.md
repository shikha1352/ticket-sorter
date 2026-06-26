# CRM Ticket Sorter

An Express.js backend that classifies one digital finance CRM ticket and returns the required JSON response.

## Endpoints

- `GET /health`
- `POST /sort-ticket`

## Install

```bash
npm install
```

## Run locally

```bash
npm start
```

The server uses `PORT` from the environment, or `8000` by default.

## Development mode

```bash
npm run dev
```

## Test

```bash
npm test
```

## Example request

```bash
curl -X POST http://localhost:8000/sort-ticket \
  -H "Content-Type: application/json" \
  -d '{"ticket_id":"T-001","channel":"app","locale":"en","message":"I sent 5000 taka to a wrong number this morning, please help me get it back"}'
```

## Example response

```json
{
  "ticket_id": "T-001",
  "case_type": "wrong_transfer",
  "severity": "high",
  "department": "dispute_resolution",
  "agent_summary": "Customer reports sending money of 5000 BDT to the wrong recipient and requests recovery.",
  "human_review_required": false,
  "confidence": 0.9
}
```

## Deployment notes

No GPU, API key, or secret is required. Deploy it to any Node-capable HTTPS host such as Render, Railway, Fly.io, or a VPS behind HTTPS.
"# ticket-sorter" 
