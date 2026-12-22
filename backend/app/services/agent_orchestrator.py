
from datetime import datetime, timezone


class AgentOrchestrator:

    def __init__(self):
        self.execution_history = []

    def orchestrate(self, tasks: list) -> dict:
        execution_id = (
            f"ORCH-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S%f')}"
        )

        task_results = {}
        execution_history = []

        for position, task in enumerate(tasks, start=1):
            task_name = task["name"]
            dependencies = task.get("depends_on", [])

            execution_record = {
                "step": position,
                "task_name": task_name,
                "status": "running",
                "started_at": datetime.now(timezone.utc).isoformat()
            }

            missing_dependencies = [
                dependency
                for dependency in dependencies
                if dependency not in task_results
                or task_results[dependency].get("status") != "completed"
            ]

            if missing_dependencies:
                execution_record["status"] = "blocked"
                execution_record["error"] = (
                    "Required tasks did not complete: "
                    + ", ".join(missing_dependencies)
                )
                execution_record["completed_at"] = (
                    datetime.now(timezone.utc).isoformat()
                )

                execution_history.append(execution_record)

                return {
                    "orchestration_id": execution_id,
                    "orchestration_status": "failed",
                    "total_tasks": len(tasks),
                    "completed_tasks": len(task_results),
                    "task_results": task_results,
                    "execution_history": execution_history
                }

            try:
                result = task["execute"](task_results)

                task_results[task_name] = {
                    "status": "completed",
                    "result": result
                }

                execution_record["status"] = "completed"
                execution_record["result_summary"] = (
                    "Task executed successfully."
                )

            except Exception as error:
                task_results[task_name] = {
                    "status": "failed",
                    "error": str(error)
                }

                execution_record["status"] = "failed"
                execution_record["error"] = str(error)

            execution_record["completed_at"] = (
                datetime.now(timezone.utc).isoformat()
            )

            execution_history.append(execution_record)

            if execution_record["status"] == "failed":
                break

        completed_tasks = sum(
            1
            for result in task_results.values()
            if result["status"] == "completed"
        )

        orchestration_status = (
            "completed"
            if completed_tasks == len(tasks)
            else "failed"
        )

        result = {
            "orchestration_id": execution_id,
            "orchestration_status": orchestration_status,
            "total_tasks": len(tasks),
            "completed_tasks": completed_tasks,
            "task_results": task_results,
            "execution_history": execution_history
        }

        self.execution_history.append(result)

        return result


agent_orchestrator = AgentOrchestrator()
