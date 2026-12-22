from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.agent_execution import AgentExecution


class AgentExecutionService:

    @staticmethod
    def record_execution(
        db: Session,
        agent_name: str,
        task_type: str,
        invoice_id: int | None,
        input_data: dict,
        output_data: dict,
        reasoning_summary: str,
        execution_status: str = "completed",
        error_message: str | None = None
    ) -> AgentExecution:

        execution = AgentExecution(
            agent_name=agent_name,
            task_type=task_type,
            invoice_id=invoice_id,
            execution_status=execution_status,
            input_data=input_data,
            output_data=output_data,
            reasoning_summary=reasoning_summary,
            error_message=error_message,
            started_at=datetime.now(timezone.utc),
            completed_at=datetime.now(timezone.utc)
        )

        db.add(execution)
        db.flush()
        db.refresh(execution)

        return execution


agent_execution_service = AgentExecutionService()