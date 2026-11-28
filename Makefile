.PHONY: install dev-backend dev-frontend test docker
install:
	cd backend && pip install -r requirements-dev.txt
	cd frontend && npm install
dev-backend:
	cd backend && uvicorn app.main:app --reload --port 8000
dev-frontend:
	cd frontend && npm run dev
test:
	cd backend && python -m pytest -q
	cd frontend && npm run typecheck
docker:
	docker compose up --build
