.PHONY: install dev-backend dev-frontend test demo docker docker-build docker-up docker-down docker-logs docker-ps

install:
	cd backend && pip install -r requirements-dev.txt
	cd frontend && npm install

dev-backend:
	cd backend && uvicorn app.main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

test:
	cd backend && python -m pytest -q
	cd frontend && npm test && npm run typecheck && npm run test:e2e

demo:
	python scripts/demo.py

docker:
	docker compose up --build

docker-build:
	docker compose build

docker-up:
	docker compose up -d --build

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f

docker-ps:
	docker compose ps
