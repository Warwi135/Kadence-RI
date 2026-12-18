# Architecture decisions

## Scope and phase boundary

The local proof of concept covers the core P0 upload, workspace authorization, asynchronous PDF processing, evidence-aware retrieval, citation, and governance paths, plus an initial cross-research comparison, report studio, and evaluation lab. Module-level completion and explicit gaps are recorded in `prd-coverage.md`. P2 workflow orchestration remains deferred until step-level evidence and approval boundaries are implemented.

## Application topology

The product uses a Next.js frontend, a modular NestJS API, a Python PDF processor, BullMQ workers, MongoDB metadata, Qdrant vectors, Redis queues, and a non-public storage volume. The API accepts and validates uploads, writes the original through the storage adapter, then enqueues work. The worker calls the internal processor and indexes chunks; HTTP upload does not wait for parsing or embeddings.

## Sessions and authorization

The API issues an opaque random session cookie and stores only its SHA-256 digest. Passwords use Node's scrypt KDF with per-password random salt. A double-submit CSRF token protects mutations. Workspace membership and role checks run in the API; the vector query is always scoped to the authorized workspace and the accessible document IDs resolved from MongoDB.

## Provider policy

Embedding and generation providers are independently configurable. Local Ollama is the default. Gemini is opt-in and limited by `GEMINI_ALLOWED_CLASSIFICATIONS`; confidential classifications are denied regardless of provider fallback. PDF text is delimited as untrusted evidence in prompts and cannot set tools or authorization scope.

## Retrieval and evidence

Chunks carry document ID, workspace ID, page range, section, type, and version metadata. Qdrant stores named dense and sparse vectors. The API fuses authorized candidates using reciprocal rank fusion, applies a bounded lexical reranking pass, and sends only selected evidence within a context character budget. Citations are constructed from retrieved point payloads and model-selected evidence IDs are validated against that set.

## Local data handling

Original files and extracted artifacts are stored outside the frontend public directory. Soft deletion immediately removes the document from eligible metadata queries and schedules vector and file cleanup. MongoDB, Redis, Qdrant, and storage ports bind to loopback for local use.

## Open organizational decisions

Real report use, external provider terms, retention and backup, production session domain, and final official Kadence brand guidelines need approval from PT Kadence International. The proposed tangerine token follows the PRD and is not represented as an official brand standard.
