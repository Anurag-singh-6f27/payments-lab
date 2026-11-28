<div align="center">

# 💳 Payment Engine

### A reliable, scalable payment backend, built in the open.

**Duplicate requests. Crashes mid-flight. Concurrent writes. Failing dependencies.**<br>
**We build the system, break it on purpose, and document what we learn.**

![Status](https://img.shields.io/badge/status-early%20development-blue)
![Type](https://img.shields.io/badge/type-open%20source-brightgreen)
![Money](https://img.shields.io/badge/real%20money-never%20(simulated%20only)-red)
![Contributions](https://img.shields.io/badge/contributions-welcome-orange)

</div>

---

## 📖 Table of Contents

- [What Is This?](#-what-is-this)
- [The Problem We're Exploring](#-the-problem-were-exploring)
- [What We Want to Demonstrate](#-what-we-want-to-demonstrate)
- [Architecture](#-architecture)
- [Core Building Blocks](#-core-building-blocks)
- [Failure Scenarios We'll Test](#-failure-scenarios-well-test)
- [Payment Lifecycle](#-payment-lifecycle)
- [Tech Stack](#-tech-stack)
- [Roadmap](#-roadmap)
- [Scope and Disclaimer](#-scope-and-disclaimer)
- [Guiding Principles](#-guiding-principles)
- [Contributing](#-contributing)

---

## 🎯 What Is This?

**Payment Engine** is an open-source backend that simulates the infrastructure behind payment processing.

Its purpose is not to provide basic endpoints that create and retrieve payment records. It is to study and implement the engineering principles that make payment systems dependable, and to verify those principles by testing the system under failure conditions.

The project begins with a small, easily understood backend. Additional infrastructure is introduced only when the limitations of the current design justify it.

> **Guiding principle:** Build a working system first, identify its limitations, and introduce complexity only when there is a clear reason to do so.

---

## 😰 The Problem We're Exploring

Consider a user who taps **Pay** in an application.

```
  Client                                        Server
    |                                              |
    |  --- POST /payments (₹500) -------------->   |  Payment saved
    |                                              |
    |  <----- response lost (timeout) ---- X ---   |
    |                                              |
    |  "Unsure if it worked. Retrying..."          |
    |                                              |
    |  --- POST /payments (₹500) -------------->   |  Payment saved AGAIN (duplicate)
```

The request reaches the server and the payment is saved, but the response is lost because of a network timeout. The client cannot tell whether the payment succeeded, so it sends the request again. A backend that processes every request without checking will now hold **two payments for a single intention**.

This is a reliability problem, and it is only the first of many. A dependable payment backend must also be able to answer the following questions:

| Question | Area |
|---|---|
| What happens if the same request arrives more than once? | **Idempotency** |
| What if the server crashes after saving a payment but before responding? | **Failure recovery** |
| How do we handle many simultaneous requests that touch the same data? | **Concurrency control** |
| How do we keep database changes correct and consistent? | **Transactions and constraints** |
| How do we process large volumes of events without blocking the API? | **Asynchronous processing** |
| What if the database or a downstream service becomes unavailable? | **Resilience** |
| How can a single payment be traced across components? | **Observability** |
| How do we confirm the system behaves correctly when components fail? | **Failure testing** |

---

## 🧪 What We Want to Demonstrate

By the end of the project, we want to be able to **explain and demonstrate**:

- ✅ REST API design
- ✅ Relational database design
- ✅ SQL constraints and indexes
- ✅ Idempotency
- ✅ Database transactions
- ✅ Concurrency control
- ✅ Automated testing
- ✅ Asynchronous processing and event-driven design
- ✅ Observability and tracing
- ✅ Performance measurement and bottleneck analysis

---

## 🏗️ Architecture

The system is a **modular monolith** for request handling, with **background workers** for asynchronous processing. This keeps the core easy to understand while still showing how event-driven pieces fit in.

```mermaid
flowchart TD
    Client(["👤 Authenticated User / Client"])
    Nginx["Nginx<br/><i>(later)</i>"]
    API["Express API<br/>Node.js + TypeScript"]
    MW["Auth · Validation ·<br/>Idempotency · Rate Limit"]
    Redis[("Redis<br/>Rate limits / Cache")]

    Client --> Nginx --> API --> MW
    MW <--> Redis

    subgraph Monolith["🧱 Modular Monolith"]
        direction LR
        Payments["Payments"]
        Idem["Idempotency"]
        Ledger["Ledger"]
        Outbox["Outbox"]
        Audit["Audit"]
        Recon["Reconciliation"]
    end

    MW --> Monolith
    Monolith --> PG[("🐘 PostgreSQL")]

    PG --> Pub["Outbox Publisher"]
    Pub --> Kafka{{"Kafka"}}

    Kafka --> PW["Payment Worker"]
    Kafka --> RW["Reconciliation Worker"]
    Kafka --> NW["Notification Worker"]

    PW --> Provider["Simulated Payment Provider"]
    RW --> Provider
    PW --> PG
    RW --> PG
    NW --> Sink["Simulated Notification Sink"]

    API -.-> OTel["OpenTelemetry"]
    PW -.-> OTel
    RW -.-> OTel
    NW -.-> OTel
    OTel -.-> Prom["Prometheus"] -.-> Graf["Grafana"]
```

**How to read it**

1. A request enters through the **Express API**, passing through authentication, validation, **idempotency checks** and **rate limiting** (backed by Redis).
2. The **modular monolith** handles the business logic and writes to **PostgreSQL** inside transactions.
3. Events are written to an **outbox** table in the *same transaction* as the data change, so nothing is lost if the server crashes.
4. An **Outbox Publisher** reliably forwards those events to **Kafka**.
5. Independent **workers** consume events to process payments, reconcile results and send notifications, all against **simulated** external services.
6. Every component emits traces and metrics through **OpenTelemetry** into **Prometheus** and **Grafana**.

---

## 🧩 Core Building Blocks

| Module | What it does | Why it matters |
|---|---|---|
| 💰 **Payments** | Creates and tracks payment records and their status | The heart of the domain |
| 🔁 **Idempotency** | Recognises repeated requests and returns the original result | Stops duplicate payments from client retries |
| 📒 **Ledger** | Records money movement as an append-only history | Makes balances explainable and auditable |
| 📤 **Outbox** | Stores events in the same transaction as data changes | Guarantees events aren't lost between DB and Kafka |
| 🕵️ **Audit** | Keeps a record of what happened and who triggered it | Traceability and accountability |
| 🧾 **Reconciliation** | Compares internal records with the (simulated) provider | Detects and fixes mismatches |
| 🚦 **Rate limiting** | Limits request volume per client | Protects the system from overload |
| 📡 **Observability** | Traces, metrics and dashboards | Lets us see what happened to any payment |

---

## 💥 Failure Scenarios We'll Test

Reliability isn't claimed, it's demonstrated. Each scenario below becomes an automated test or a documented experiment.

| Scenario | Expected behaviour |
|---|---|
| Same request sent twice | Only one payment is created; the retry gets the original result |
| Same request sent concurrently | Exactly one wins; no duplicates |
| Server crashes after saving, before responding | Retry is safe and returns the same outcome |
| Crash between a DB write and event publishing | Outbox ensures the event is still published |
| Database temporarily unavailable | Request fails cleanly; no partial state |
| Downstream provider fails or times out | Payment moves to a defined state and can be retried or reconciled |
| Duplicate event delivered to a worker | Handling is safe to repeat |
| Traffic spike | Rate limiting protects the API; bottlenecks are measured, not guessed |

---

## 🔄 Payment Lifecycle

A saved record is **not** proof that money moved. A new payment starts as `PENDING` and only changes through defined transitions.

```mermaid
stateDiagram-v2
    [*] --> PENDING: Payment request recorded
    PENDING --> SUCCESS: Simulated processing succeeds
    PENDING --> FAILED: Simulated processing fails
    SUCCESS --> [*]
    FAILED --> [*]
```

| Status | Meaning |
|---|---|
| `PENDING` | The request was recorded. Nothing is confirmed yet. |
| `SUCCESS` | The simulated provider confirmed the payment. |
| `FAILED` | Processing failed. |

> We never claim a payment succeeded just because its row was saved.

---

## 🛠️ Tech Stack

| Layer | Technology | Stage |
|---|---|---|
| Runtime and API | Node.js, Express.js, TypeScript | 🟢 Initial |
| Database | PostgreSQL | 🟢 Initial |
| Caching and rate limiting | Redis | 🟡 Planned |
| Event streaming | Kafka | 🟡 Planned |
| Containers | Docker | 🟡 Planned |
| Testing | Automated unit, integration and failure tests | 🟡 Planned |
| CI/CD | Automated build, test and deploy pipeline | 🟡 Planned |
| Observability | OpenTelemetry, Prometheus, Grafana | 🟡 Planned |
| Reverse proxy | Nginx | 🔵 Later |

---

## 🗺️ Roadmap

We build in stages. Each stage ends with something that works, is tested, and is documented.

| Stage | Focus | Highlights |
|---|---|---|
| **1. Foundation** | A small, understandable backend | REST API, PostgreSQL schema, constraints and indexes, payments recorded as `PENDING` |
| **2. Reliability** | Correctness under retries and races | Idempotency, transactions, concurrency control, automated tests |
| **3. Simulated processing** | Status transitions and failure handling | Simulated provider, `PENDING` to `SUCCESS` or `FAILED` |
| **4. Async processing** | Keep the API fast | Outbox pattern, Kafka, payment and notification workers |
| **5. Financial integrity** | Trustworthy records | Ledger, audit trail, reconciliation |
| **6. Protection and performance** | Handle load safely | Redis, rate limiting, caching, load testing and bottleneck analysis |
| **7. Operations** | Run it like a real service | Docker, CI/CD, OpenTelemetry, Prometheus, Grafana |

> The order may change as we learn. Each addition should be justified by a real limitation we've observed.

---

## ⚠️ Scope and Disclaimer

This is a **learning and engineering project**, not a production payment system.

- 🚫 It does **not** transfer real money
- 🚫 It does **not** connect to banks or real payment networks
- 🚫 It should **not** be used to process real financial transactions
- ✅ All providers and notification channels are **simulated**

---

## 🧭 Guiding Principles

1. **Start simple.** Build the smallest thing that works.
2. **Find the limit, then add the tool.** No technology without a reason.
3. **Test the failures.** If we haven't broken it on purpose, we don't know that it works.
4. **Measure, don't guess.** Optimise bottlenecks we've actually observed.
5. **Document the decisions.** Explain *why*, not just *what*.
6. **Stay approachable.** Keep the architecture understandable so others can contribute.

---

## 🤝 Contributing

Contributions, ideas and questions are welcome, especially from anyone interested in backend reliability, distributed systems and payments engineering.

- 💬 Open an issue to discuss ideas or failure scenarios worth testing
- 🐛 Report bugs or unclear documentation
- 🔧 Pick up an open task once the foundation is in place

---

<div align="center">

**Build it. Break it. Understand it.** 💳🔧

*An open-source journey into reliable payment backends.*

</div>