# Pin the runtime to the Python version used by the local Piston stack.
FROM python:3.12.0-slim

# Create a non-root user
RUN useradd -m -s /bin/bash executoruser

# Prepare workspace directory with correct ownership BEFORE switching user
RUN mkdir -p /workspace && chown executoruser:executoruser /workspace

# Switch to non-root user
USER executoruser

# Set working directory
WORKDIR /workspace

# Set default command
CMD ["python3"]