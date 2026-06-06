from celery import Celery
import os

redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "worker",
    broker=redis_url,
    backend=redis_url
)

celery_app.conf.task_routes = {
    "app.worker.run_simulation": "main-queue",
}

@celery_app.task
def run_simulation(mesh_data: dict):
    # Long running CFD simulation task
    print(f"Running simulation for mesh: {mesh_data.get('mesh_id')}")
    # In practice, this would invoke the BloodFlowSolver
    return {"status": "completed", "result_path": "/app/data/sim_results/patient_042.json"}
