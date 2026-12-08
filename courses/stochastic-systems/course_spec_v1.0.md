# Course Specification v1.0

## 1. Identity

- **Title:** Stochastic Systems: Processes, Dynamics, and Complex Systems
- **Ukrainian title:** Стохастичні системи: процеси, динаміка та складні системи
- **Course ID:** SUBIT-ADASTRA-COURSE-STOCHASTIC-SYSTEMS
- **Version:** 1.0
- **Status:** Approved curriculum
- **Research hub:** SUBIT-ADASTRA
- **Primary language:** English; Ukrainian companion materials are permitted.
- **Level:** Upper-undergraduate to graduate, with optional advanced extensions.
- **Recommended format:** 24 modules; adaptable to a 14–16 week semester or a self-paced research course.

## 2. Rationale and scope

The course presents stochastic processes as mathematical objects used to describe systems evolving under probabilistic laws. It connects probability foundations with discrete-time and continuous-time processes, stochastic calculus, stochastic differential equations, spatial and interacting systems, filtering and control, computational methods, and selected contemporary research areas.

The title deliberately extends beyond the traditional label *Theory of Stochastic Processes*. Modern work increasingly connects process theory to stochastic analysis, rough paths, stochastic partial differential equations, nonequilibrium thermodynamics, collective dynamics, and generative machine learning. These are connected fields, not interchangeable topics; their assumptions and mathematical tools are made explicit.

The course is not intended to turn every phenomenon into a stochastic model. It teaches when a stochastic description is justified, what it captures, what it omits, and how its conclusions depend on assumptions and evidence.

## 3. Aims

Students will learn to:
1. formulate probability spaces and random variables rigorously;
2. identify and analyse discrete- and continuous-time stochastic processes;
3. use Markov, Poisson, martingale, Brownian, and diffusion models;
4. understand the mathematical basis of stochastic integration and SDEs;
5. connect stochastic processes with generators, semigroups, and evolution equations;
6. recognize memory, spatial dependence, interaction, and collective effects;
7. implement and evaluate computational stochastic models;
8. critically assess applications in biology, neuroscience, physics, cosmology, and machine learning;
9. distinguish established mathematical results from modelling assumptions, analogies, and open research hypotheses.

## 4. Prerequisites

### Required
- Single-variable and multivariable calculus.
- Linear algebra, including eigenvalues, eigenvectors, and matrix operations.
- Introductory probability and statistics.
- Basic differential equations.
- Ability to program at an introductory level (Python is recommended, but the course is language-agnostic).

### Strongly recommended
- Real analysis: sequences, continuity, integration, and convergence.
- Basic measure and integration concepts.
- Familiarity with numerical computation and data visualization.

### Bridging material
Students without measure-theoretic probability may use an initial bridge covering sets, sigma-algebras, measures, measurable functions, and Lebesgue integration. The bridge supplements but does not replace the formal foundations in Modules 2–4.

## 5. Learning outcomes

On successful completion, a student should be able to:

- **LO1 — Foundations:** define probability spaces, random variables, distributions, conditional expectation, independence, and modes of convergence.
- **LO2 — Process structure:** describe a stochastic process through its index set, state space, finite-dimensional distributions, paths, and dependence structure.
- **LO3 — Discrete models:** analyse random walks, Markov chains, stationary distributions, Poisson processes, renewal processes, and martingales.
- **LO4 — Continuous models:** explain Brownian motion, stochastic integration, Itô calculus, and the formulation and solution concepts of SDEs.
- **LO5 — Analytical connections:** relate Markov generators and semigroups to Kolmogorov equations, Fokker–Planck equations, and selected PDE methods.
- **LO6 — Advanced structures:** identify the modelling and analytical consequences of memory, spatial dependence, interacting particles, and stochastic control.
- **LO7 — Computation:** implement simulations, assess numerical error, estimate parameters, and communicate reproducible computational results.
- **LO8 — Critical modelling:** state assumptions, assess limitations, distinguish correlation from causation, and interpret uncertainty appropriately.
- **LO9 — Research synthesis:** formulate a bounded interdisciplinary question and map it to a defensible stochastic model.
- **LO10 — SUBIT-ADASTRA contextualization:** compare selected process structures across MICRO, MESO, MACRO, and META without asserting unsupported mechanistic equivalence.

## 6. Curriculum architecture

The approved syllabus contains 24 modules grouped into six parts:

1. Foundations of Probability — Modules 1–4.
2. Discrete Stochastic Processes — Modules 5–10.
3. Continuous Stochastic Processes — Modules 11–15.
4. Advanced Stochastic Systems — Modules 16–19.
5. Frontiers of Stochastic Science — Modules 20–22.
6. Computational and Interdisciplinary Research — Modules 23–24.

The complete module-by-module scope is specified in [syllabus_v1.0.md](syllabus_v1.0.md). The six-part sequence is pedagogical rather than a claim that every topic has a single linear dependency.

## 7. Recommended delivery

A standard semester implementation may use 14–16 weeks. The 24 modules are units of content, not a requirement to teach exactly one module per week. Some foundational modules require more than one meeting; advanced topics may be selected according to the cohort.

Suggested allocation:
- Lectures and guided derivations: 40%.
- Problem-solving sessions: 20%.
- Computational laboratories: 20%.
- Research discussion and project supervision: 20%.

A self-paced implementation may preserve the same module sequence while allowing variable duration.

## 8. Assessment framework

Recommended assessment weights (adjustable by the instructor):
- Problem sets and mathematical exercises: 25%.
- Computational laboratories and reproducibility: 20%.
- Mid-course assessment: 15%.
- Critical reading / short research commentary: 10%.
- Final interdisciplinary project: 30%.

Assessment should reward correct reasoning, explicit assumptions, mathematical accuracy, interpretation, and reproducibility—not merely a plausible numerical output.

### Minimum completion requirements
- Demonstrate competence in probability foundations and at least one discrete- and one continuous-time process family.
- Submit computational work with reproducible methods and documented limitations.
- Complete a final project that identifies the model, assumptions, evidence, and scope of conclusions.
- Clearly label speculative cross-domain interpretations as hypotheses rather than established results.

## 9. Standard lesson structure

Every lesson follows the shared [lesson template](lesson_template.md):
1. Learning objectives and motivating question.
2. Conceptual introduction and intuition.
3. Formal definitions, assumptions, propositions, and proofs.
4. Worked examples and exercises.
5. Computational laboratory or analytical demonstration, where appropriate.
6. Application or interdisciplinary case study.
7. Limitations, common errors, and interpretation.
8. Review questions, independent work, and further reading.

## 10. Computational practice

Python is recommended for numerical experiments, visualization, and reproducibility. Libraries may be used as computational tools, but students must understand the model and numerical method being applied. A software output is not a proof. Each laboratory should record:
- model specification and parameter choices;
- random seed and generator details where relevant;
- algorithm and discretization method;
- sample size and computational environment;
- convergence or error checks;
- uncertainty, limitations, and interpretation.

## 11. Research integration: SUBIT-ADASTRA

The course is hosted by SUBIT-ADASTRA and may motivate carefully scoped research questions across four levels:

- **MICRO — Cellular:** stochastic gene expression, molecular reactions, biochemical networks, population variability.
- **MESO — Consciousness:** neural spike trains, stochastic neural dynamics, sensory inference, learning, and cognitive uncertainty.
- **MACRO — Cosmos:** stochastic fields, fluctuations, statistical physics, and probabilistic methods in cosmological modelling.
- **META — Harmony / Algorithm / SUBIT:** formal comparison of state spaces, transition structures, histories, invariants, and model transformations.

These are application domains, not claims of a universal common mechanism. Every cross-level comparison must specify the mathematical object being compared, the preserved structure, the transformation, the empirical or theoretical support, and the limits of the analogy.

## 12. Methodological safeguards

The course adopts the following rules:

1. **DO NOT COLLAPSE — CONTEXTUALIZE.** Preserve the domain-specific meaning of every model.
2. A stochastic model is a formal description with assumptions; it is not automatically an ontological statement about the world.
3. Randomness is not automatically equivalent to ignorance or incomplete information.
4. The Markov property is a modelling condition, not a universal property of natural systems.
5. A state need not encode the full history; if memory matters, represent it explicitly or justify a state augmentation.
6. Distinguish probability of a transition, admissibility of a transition, and an actually realized trajectory.
7. Distinguish mathematical theorem, empirical finding, modelling convention, analogy, and research hypothesis.
8. Do not use SUBIT terminology as a substitute for standard mathematical definitions or proofs.
9. Cross-scale similarities require operational definitions and explicit tests; visual or verbal resemblance is insufficient.
10. Report uncertainty and model limitations rather than hiding them behind a single estimate.

## 13. Versioning and change control

Version 1.0 establishes the approved curriculum and learning architecture. Changes to module titles, order, or scope should be recorded in the repository history and summarized in the course changelog. Individual lecture notes, labs, and project briefs may evolve without changing the approved syllabus unless the core learning outcomes or curriculum architecture are materially altered.

## 14. Definition of completion

The course is considered fully developed for delivery when each of the 24 modules has:
- a complete lesson using the standard template;
- a curated reading list;
- worked examples and exercises;
- a lab or an explicitly justified non-computational alternative;
- assessment criteria;
- clearly stated assumptions and limitations.

The approved curriculum does not imply that all lesson materials have already been authored.
