import sqlite3
from collections import defaultdict

from app.services.topic_analysis import normalize_topic_name


class PrerequisiteCycleError(ValueError):
    pass


PREREQUISITE_RULES = {
    "Data Structures and Algorithms": ("Programming Fundamentals",),
    "Object-Oriented Programming": ("Programming Fundamentals",),
    "Python Fundamentals": ("Programming Fundamentals",),
    "SQL and Relational Databases": ("Programming Fundamentals",),
    "Database Indexing": ("SQL and Relational Databases",),
    "REST API Design": (
        "Programming Fundamentals",
        "HTTP and Networking Fundamentals",
    ),
    "API Authentication": ("REST API Design",),
    "Application Security": ("API Authentication",),
    "Unit Testing": ("Programming Fundamentals",),
    "Docker and Containers": ("Linux Fundamentals",),
    "Continuous Integration and Delivery": (
        "Git and Version Control",
        "Unit Testing",
    ),
    "Deployment and Operations": (
        "Docker and Containers",
        "HTTP and Networking Fundamentals",
    ),
    "Monitoring and Logging": ("Deployment and Operations",),
    "Async Programming": ("Programming Fundamentals",),
}


def topological_sort(
    topic_ids: list[str],
    edges: list[tuple[str, str]],
    priorities: dict[str, float] | None = None,
) -> list[str]:
    node_set = set(topic_ids)
    prerequisites: dict[str, set[str]] = {node: set() for node in node_set}
    dependants: dict[str, set[str]] = defaultdict(set)

    for topic_id, prerequisite_id in edges:
        if topic_id in node_set and prerequisite_id in node_set:
            prerequisites[topic_id].add(prerequisite_id)
            dependants[prerequisite_id].add(topic_id)

    ready = [node for node, required in prerequisites.items() if not required]
    ordered: list[str] = []
    while ready:
        ready.sort(
            key=lambda node: (
                -(priorities or {}).get(node, 0.0),
                node,
            )
        )
        current = ready.pop(0)
        ordered.append(current)
        for dependant in sorted(dependants[current]):
            prerequisites[dependant].discard(current)
            if not prerequisites[dependant] and dependant not in ordered and dependant not in ready:
                ready.append(dependant)

    if len(ordered) != len(node_set):
        cyclic_nodes = sorted(node_set.difference(ordered))
        raise PrerequisiteCycleError(
            "Prerequisite relationships contain a cycle involving: "
            + ", ".join(cyclic_nodes)
        )
    return ordered


def detect_topic_prerequisites(
    connection: sqlite3.Connection,
) -> list[dict[str, str]]:
    topics = connection.execute("SELECT id, name FROM topics").fetchall()
    topic_ids = [topic["id"] for topic in topics]
    topic_by_name = {
        normalize_topic_name(topic["name"]): topic["id"] for topic in topics
    }

    existing_edges = [
        (row["topic_id"], row["prerequisite_topic_id"])
        for row in connection.execute(
            "SELECT topic_id, prerequisite_topic_id FROM topic_prerequisites"
        ).fetchall()
    ]
    inferred_edges = [
        (topic_by_name[normalize_topic_name(topic_name)], topic_by_name[normalize_topic_name(prerequisite_name)])
        for topic_name, prerequisite_names in PREREQUISITE_RULES.items()
        if normalize_topic_name(topic_name) in topic_by_name
        for prerequisite_name in prerequisite_names
        if normalize_topic_name(prerequisite_name) in topic_by_name
    ]
    all_edges = list(dict.fromkeys(existing_edges + inferred_edges))

    topological_sort(topic_ids, all_edges)
    with connection:
        connection.executemany(
            """
            INSERT OR IGNORE INTO topic_prerequisites
                (topic_id, prerequisite_topic_id)
            VALUES (?, ?)
            """,
            inferred_edges,
        )

    return [
        {"topic_id": topic_id, "prerequisite_topic_id": prerequisite_id}
        for topic_id, prerequisite_id in sorted(all_edges)
    ]


def get_topic_prerequisites(
    connection: sqlite3.Connection, topic_id: str
) -> tuple[list[str], list[str]]:
    prerequisites = [
        row["prerequisite_topic_id"]
        for row in connection.execute(
            """
            SELECT prerequisite_topic_id
            FROM topic_prerequisites
            WHERE topic_id = ?
            ORDER BY prerequisite_topic_id
            """,
            (topic_id,),
        ).fetchall()
    ]
    dependants = [
        row["topic_id"]
        for row in connection.execute(
            """
            SELECT topic_id
            FROM topic_prerequisites
            WHERE prerequisite_topic_id = ?
            ORDER BY topic_id
            """,
            (topic_id,),
        ).fetchall()
    ]
    return prerequisites, dependants
