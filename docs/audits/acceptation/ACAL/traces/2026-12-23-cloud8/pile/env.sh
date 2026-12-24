export DJANGO_SETTINGS_MODULE=erp_agentique.settings.dev DJANGO_SECRET_KEY=ci-only-secret-key-not-used-in-production DJANGO_DEBUG=True
export DB_NAME=erp_db DB_USER=erp_user DB_PASSWORD=ci_password DB_HOST=127.0.0.1 DB_PORT=5432 REDIS_HOST=127.0.0.1 REDIS_PORT=6379
export MINIO_ENDPOINT=localhost:9000 MINIO_ROOT_USER=erp_admin MINIO_ROOT_PASSWORD=erp_minio_password MINIO_BUCKET_PDF=erp-pdf MINIO_BUCKET_UPLOADS=erp-uploads
export TENANT_RATE_LIMIT=0 LOGIN_RATE_LIMIT=1000/minute
export PATH=/tmp/claude-0/s/596478613946/scratchpad/venv/bin:$PATH
