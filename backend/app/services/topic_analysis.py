from dataclasses import dataclass, field
import re
import sqlite3
import unicodedata
from uuid import uuid4


@dataclass(frozen=True)
class TopicRule:
    name: str
    category: str
    difficulty_level: str
    is_foundational: bool
    is_production_critical: bool
    base_importance: float
    aliases: tuple[str, ...]
    description: str


@dataclass
class TopicCandidate:
    rule: TopicRule | None
    name: str
    category: str
    difficulty_level: str
    is_foundational: bool
    is_production_critical: bool
    base_importance: float
    description: str
    evidence: set[str] = field(default_factory=set)
    match_count: int = 0
    heading_match: bool = False


TOPIC_RULES = (
    TopicRule(
        "Programming Fundamentals", "programming", "beginner", True, False, 0.75,
        ("programming fundamentals", "programming basics", "computer programming"),
        "Core programming concepts such as variables, control flow, and functions.",
    ),
    TopicRule(
        "Object-Oriented Programming", "programming", "intermediate", False, False, 0.62,
        ("object-oriented programming", "object oriented programming", "oop"),
        "Objects, classes, encapsulation, and related programming concepts.",
    ),
    TopicRule(
        "Python Fundamentals", "programming", "beginner", True, False, 0.72,
        ("python fundamentals", "python basics", "python programming", "python"),
        "Python syntax and core language concepts.",
    ),
    TopicRule(
        "Data Structures and Algorithms", "programming", "intermediate", True, False, 0.78,
        ("data structures", "algorithms", "data structures and algorithms"),
        "Common data structures, algorithmic thinking, and complexity.",
    ),
    TopicRule(
        "Stack",
        "programming",
        "intermediate",
        True,
        False,
        0.82,
        (
            "stack",
            "stack overflow",
            "stack underflow",
            "array implementation of stack",
        ),
        (
            "The stack data structure, including push and pop operations, overflow, "
            "underflow, and array implementation."
        ),
    ),
    TopicRule(
        "SQL and Relational Databases", "data", "beginner", True, False, 0.76,
        ("relational databases", "relational database", "sql"),
        "Relational data modeling and SQL queries.",
    ),
    TopicRule(
        "Database Indexing", "data", "intermediate", False, True, 0.82,
        ("database indexing", "database indexes", "indexing"),
        "Indexes and their impact on query performance.",
    ),
    TopicRule(
        "HTTP and Networking Fundamentals", "backend", "beginner", True, True, 0.78,
        ("networking fundamentals", "networking basics", "tcp/ip", "http"),
        "HTTP and network concepts used by backend systems.",
    ),
    TopicRule(
        "REST API Design", "backend", "intermediate", False, True, 0.88,
        ("rest api design", "restful api", "rest api", "api design"),
        "Designing consistent, usable HTTP APIs.",
    ),
    TopicRule(
        "API Authentication", "security", "intermediate", False, True, 0.88,
        ("api authentication", "authentication", "oauth", "jwt"),
        "Verifying identity and managing API access.",
    ),
    TopicRule(
        "Application Security", "security", "advanced", False, True, 0.94,
        ("application security", "secure coding", "owasp"),
        "Practical application security and common vulnerability prevention.",
    ),
    TopicRule(
        "Unit Testing", "testing", "beginner", True, True, 0.84,
        ("unit testing", "unit tests", "pytest", "automated testing"),
        "Testing small units of application behavior.",
    ),
    TopicRule(
        "Git and Version Control", "operations", "beginner", True, True, 0.8,
        ("git", "version control", "source control"),
        "Tracking and collaborating on source code changes.",
    ),
    TopicRule(
        "Linux Fundamentals", "infrastructure", "beginner", True, False, 0.7,
        ("linux fundamentals", "linux basics", "linux"),
        "Command-line and operating-system basics for Linux.",
    ),
    TopicRule(
        "Docker and Containers", "infrastructure", "intermediate", False, True, 0.86,
        ("docker", "containers", "containerization"),
        "Building and running applications in containers.",
    ),
    TopicRule(
        "Continuous Integration and Delivery", "operations", "intermediate", False, True, 0.9,
        ("continuous integration", "continuous delivery", "ci/cd", "cicd"),
        "Automating software validation and delivery workflows.",
    ),
    TopicRule(
        "Cloud Fundamentals", "infrastructure", "beginner", True, True, 0.78,
        ("cloud fundamentals", "cloud computing", "cloud basics"),
        "Core cloud service and deployment concepts.",
    ),
    TopicRule(
        "Deployment and Operations", "operations", "advanced", False, True, 0.92,
        ("deployment and operations", "deployment", "production operations"),
        "Deploying, operating, and maintaining production services.",
    ),
    TopicRule(
        "Monitoring and Logging", "operations", "intermediate", False, True, 0.86,
        ("monitoring and logging", "observability", "application monitoring", "logging"),
        "Using logs and monitoring to understand running systems.",
    ),
    TopicRule(
        "Async Programming", "programming", "advanced", False, True, 0.74,
        ("asynchronous programming", "async programming", "asyncio", "concurrency"),
        "Concurrency and asynchronous execution patterns.",
    ),
)

_RULE_BY_NAME = {rule.name: rule for rule in TOPIC_RULES}
_IGNORED_HEADINGS = {
    "overview",
    "introduction",
    "summary",
    "conclusion",
    "references",
    "contents",
}


def normalize_topic_name(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    return " ".join(re.findall(r"[a-z0-9+#.]+", normalized))


def _contains_phrase(text: str, phrase: str) -> bool:
    pattern = rf"(?<!\w){re.escape(phrase.casefold())}(?!\w)"
    return re.search(pattern, text.casefold()) is not None


def _importance_score(
    is_foundational: bool,
    is_production_critical: bool,
    confidence: float,
    base_importance: float,
) -> float:
    score = (
        0.40 * int(is_foundational)
        + 0.35 * int(is_production_critical)
        + 0.15 * confidence
        + 0.10 * base_importance
    )
    return round(min(1.0, max(0.0, score)), 3)


def _importance_rationale(
    description: str, evidence_count: int, importance_score: float
) -> str:
    return (
        f"{description} Evidence found in {evidence_count} chunk(s). "
        f"Importance = 0.40×foundational + 0.35×production-critical "
        f"+ 0.15×evidence confidence + 0.10×catalog importance "
        f"({importance_score:.3f})."
    )


def identify_topic_candidates(chunks: list[sqlite3.Row]) -> list[dict[str, object]]:
    candidates: dict[str, TopicCandidate] = {}

    def add_candidate(
        key: str,
        name: str,
        category: str,
        difficulty_level: str,
        foundational: bool,
        production_critical: bool,
        base_importance: float,
        description: str,
        chunk_id: str,
        heading_match: bool = False,
        rule: TopicRule | None = None,
    ) -> None:
        candidate = candidates.get(key)
        if candidate is None:
            candidate = TopicCandidate(
                rule=rule,
                name=name,
                category=category,
                difficulty_level=difficulty_level,
                is_foundational=foundational,
                is_production_critical=production_critical,
                base_importance=base_importance,
                description=description,
            )
            candidates[key] = candidate
        candidate.evidence.add(chunk_id)
        candidate.match_count += 1
        candidate.heading_match = candidate.heading_match or heading_match

    for chunk in chunks:
        text = f"{chunk['section_label'] or ''}\n{chunk['extracted_text']}"
        matched_rules: set[str] = set()
        for rule in TOPIC_RULES:
            matching_aliases = [
                alias for alias in rule.aliases if _contains_phrase(text, alias)
            ]
            if rule.name == "Stack" and _contains_phrase(text, "stack"):
                matching_aliases.extend(
                    term
                    for term in (
                        "push",
                        "pop",
                        "overflow",
                        "underflow",
                        "array implementation",
                    )
                    if _contains_phrase(text, term)
                )
            if not matching_aliases:
                continue
            matched_rules.add(rule.name)
            add_candidate(
                normalize_topic_name(rule.name),
                rule.name,
                rule.category,
                rule.difficulty_level,
                rule.is_foundational,
                rule.is_production_critical,
                rule.base_importance,
                rule.description,
                chunk["id"],
                heading_match=bool(
                    chunk["section_label"]
                    and any(
                        _contains_phrase(chunk["section_label"], alias)
                        for alias in matching_aliases
                    )
                ),
                rule=rule,
            )

        heading = (chunk["section_label"] or "").strip()
        heading_key = normalize_topic_name(heading)
        if heading and heading_key not in _IGNORED_HEADINGS and not matched_rules:
            add_candidate(
                heading_key,
                heading,
                "general",
                "intermediate",
                False,
                False,
                0.5,
                f"Topic surfaced from the document section heading “{heading}”.",
                chunk["id"],
                heading_match=True,
            )

    results: list[dict[str, object]] = []
    for candidate in candidates.values():
        confidence = min(
            0.99,
            0.55
            + 0.07 * min(candidate.match_count, 4)
            + (0.1 if candidate.heading_match else 0),
        )
        importance = _importance_score(
            candidate.is_foundational,
            candidate.is_production_critical,
            confidence,
            candidate.base_importance,
        )
        rationale = _importance_rationale(
            candidate.description,
            len(candidate.evidence),
            importance,
        )
        results.append(
            {
                "name": candidate.name,
                "description": candidate.description,
                "category": candidate.category,
                "difficulty_level": candidate.difficulty_level,
                "is_foundational": candidate.is_foundational,
                "is_production_critical": candidate.is_production_critical,
                "confidence": round(confidence, 3),
                "importance_score": importance,
                "rationale": rationale,
                "source_chunk_ids": sorted(candidate.evidence),
            }
        )
    return sorted(results, key=lambda item: normalize_topic_name(str(item["name"])))


def identify_topics_for_material(
    connection: sqlite3.Connection, material_id: str
) -> list[dict[str, object]]:
    chunks = connection.execute(
        """
        SELECT id, section_label, extracted_text
        FROM content_chunks
        WHERE material_id = ?
        ORDER BY chunk_index
        """,
        (material_id,),
    ).fetchall()
    candidates = identify_topic_candidates(chunks)

    if not candidates:
        return []

    with connection:
        for candidate in candidates:
            key = normalize_topic_name(str(candidate["name"]))
            existing = connection.execute(
                "SELECT id, importance_score FROM topics WHERE lower(name) = ?",
                (key,),
            ).fetchone()
            if existing is None:
                topic_id = str(uuid4())
                connection.execute(
                    """
                    INSERT INTO topics
                        (id, name, description, is_foundational,
                         is_production_critical, confidence, rationale,
                         category, difficulty_level, importance_score)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        topic_id,
                        candidate["name"],
                        candidate["description"],
                        int(bool(candidate["is_foundational"])),
                        int(bool(candidate["is_production_critical"])),
                        candidate["confidence"],
                        candidate["rationale"],
                        candidate["category"],
                        candidate["difficulty_level"],
                        candidate["importance_score"],
                    ),
                )
            else:
                topic_id = existing["id"]
                importance_score = max(
                    float(existing["importance_score"]),
                    float(candidate["importance_score"]),
                )
                rationale = _importance_rationale(
                    str(candidate["description"]),
                    len(candidate["source_chunk_ids"]),
                    importance_score,
                )
                connection.execute(
                    """
                    UPDATE topics
                    SET confidence = MAX(COALESCE(confidence, 0), ?),
                        importance_score = ?,
                        rationale = ?
                    WHERE id = ?
                    """,
                    (
                        candidate["confidence"],
                        importance_score,
                        rationale,
                        topic_id,
                    ),
                )

            connection.execute(
                "INSERT OR IGNORE INTO material_topics (material_id, topic_id) VALUES (?, ?)",
                (material_id, topic_id),
            )
            connection.executemany(
                "INSERT OR IGNORE INTO topic_chunks (topic_id, chunk_id) VALUES (?, ?)",
                [(topic_id, chunk_id) for chunk_id in candidate["source_chunk_ids"]],
            )

    return list_topics(connection, material_id=material_id)


def list_topics(
    connection: sqlite3.Connection, material_id: str | None = None
) -> list[dict[str, object]]:
    material_filter = ""
    parameters: tuple[str, ...] = ()
    if material_id is not None:
        material_filter = "WHERE EXISTS (SELECT 1 FROM material_topics mt WHERE mt.topic_id = t.id AND mt.material_id = ?)"
        parameters = (material_id,)

    rows = connection.execute(
        f"""
        SELECT t.id, t.name, t.description, t.category, t.difficulty_level,
               t.is_foundational, t.is_production_critical, t.confidence,
               t.importance_score, t.rationale
        FROM topics AS t
        {material_filter}
        ORDER BY t.importance_score DESC, t.name COLLATE NOCASE
        """,
        parameters,
    ).fetchall()

    topics: list[dict[str, object]] = []
    for row in rows:
        topic = dict(row)
        topic["is_foundational"] = bool(topic["is_foundational"])
        topic["is_production_critical"] = bool(topic["is_production_critical"])
        topic["source_material_ids"] = [
            source["material_id"]
            for source in connection.execute(
                "SELECT material_id FROM material_topics WHERE topic_id = ? ORDER BY material_id",
                (topic["id"],),
            ).fetchall()
        ]
        topic["source_chunk_ids"] = [
            source["chunk_id"]
            for source in connection.execute(
                "SELECT chunk_id FROM topic_chunks WHERE topic_id = ? ORDER BY chunk_id",
                (topic["id"],),
            ).fetchall()
        ]
        topics.append(topic)
    return topics


def get_topic(
    connection: sqlite3.Connection, topic_id: str
) -> dict[str, object] | None:
    for topic in list_topics(connection):
        if topic["id"] == topic_id:
            return topic
    return None
