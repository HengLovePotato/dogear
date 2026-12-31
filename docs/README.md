# Dogear documentation

Organised by what you need right now, following [Diátaxis](https://diataxis.fr/).

|                 | Learning                                                                                    | Doing                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Practical**   | **Tutorial** — [Your first week with Dogear](TUTORIAL.md)                                   | **How-to guides** — [HOW-TO.md](HOW-TO.md): run locally, add a migration, deploy behind HTTPS, reset demo data, regenerate diagrams and the OpenAPI file |
| **Theoretical** | **Explanation** — [Architecture](ARCHITECTURE.md) and the [decision records](adr/README.md) | **Reference** — [REST API](API.md), [OpenAPI 3.1](openapi.yaml), [Database](DATABASE.md), [configuration](../README.md#configuration)                    |

## Diagrams

Sources are Mermaid files in [diagrams/](diagrams/) with SVG renders next to them; the Markdown
pages embed the same sources so GitHub renders them inline.

| Diagram                | Source                                                        | Render                                   | Shown in                                              |
| ---------------------- | ------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------- |
| C4 context             | [c4-context.mmd](diagrams/c4-context.mmd)                     | [svg](diagrams/c4-context.svg)           | [Architecture](ARCHITECTURE.md#context-c4-level-1)    |
| C4 containers          | [c4-container.mmd](diagrams/c4-container.mmd)                 | [svg](diagrams/c4-container.svg)         | [Architecture](ARCHITECTURE.md#containers-c4-level-2) |
| C4 components          | [c4-component.mmd](diagrams/c4-component.mmd)                 | [svg](diagrams/c4-component.svg)         | [Architecture](ARCHITECTURE.md#components-c4-level-3) |
| DFD level 0            | [dfd-level0.mmd](diagrams/dfd-level0.mmd)                     | [svg](diagrams/dfd-level0.svg)           | [Architecture](ARCHITECTURE.md#data-flow)             |
| DFD level 1            | [dfd-level1.mmd](diagrams/dfd-level1.mmd)                     | [svg](diagrams/dfd-level1.svg)           | [Architecture](ARCHITECTURE.md#data-flow)             |
| ERD                    | [erd.mmd](diagrams/erd.mmd)                                   | [svg](diagrams/erd.svg)                  | [Database](DATABASE.md#entity-relationship-diagram)   |
| Sign-in sequence       | [sequence-auth.mmd](diagrams/sequence-auth.mmd)               | [svg](diagrams/sequence-auth.svg)        | [Architecture](ARCHITECTURE.md#signing-in)            |
| Log-a-session sequence | [sequence-log-session.mmd](diagrams/sequence-log-session.mmd) | [svg](diagrams/sequence-log-session.svg) | [Architecture](ARCHITECTURE.md#logging-a-session)     |
| Read state machine     | [state-read.mmd](diagrams/state-read.mmd)                     | [svg](diagrams/state-read.svg)           | [Architecture](ARCHITECTURE.md#read-lifecycle)        |
| Deployment             | [deployment.mmd](diagrams/deployment.mmd)                     | [svg](diagrams/deployment.svg)           | [Architecture](ARCHITECTURE.md#deployment)            |
