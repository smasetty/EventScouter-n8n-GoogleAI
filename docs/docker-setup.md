# Docker Setup Guide for Raspberry Pi 5

This guide covers installing Docker Engine and running n8n on a Raspberry Pi 5 with Debian.

---

## Prerequisites

- Raspberry Pi 5 with Debian 13 (Trixie) or Debian 12 (Bookworm)
- SSH access to the Pi
- NVME SSD (recommended for storage)

## System Information

| Item | Value |
|------|-------|
| **Pi IP** | 192.168.68.102 |
| **Username** | smasetty |
| **Architecture** | aarch64 (ARM 64-bit) |
| **OS** | Debian GNU/Linux 13 (trixie) |

---

## Part 1: Install Docker Engine

### Step 1: Update System

```bash
sudo apt update && sudo apt upgrade -y
```

### Step 2: Install Dependencies

```bash
sudo apt install -y ca-certificates curl gnupg
```

### Step 3: Add Docker's GPG Key

```bash
sudo install -m 0755 -d /etc/apt/keyrings

curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg

sudo chmod a+r /etc/apt/keyrings/docker.gpg
```

### Step 4: Add Docker Repository

```bash
# Using bookworm (stable) since trixie is testing
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian \
  bookworm stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
```

### Step 5: Install Docker Engine

```bash
sudo apt update

sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

### Step 6: Add User to Docker Group

```bash
sudo usermod -aG docker $USER
```

### Step 7: Log Out and Back In

```bash
exit
```

Then reconnect:

```bash
ssh smasetty@192.168.68.102
```

### Step 8: Verify Installation

```bash
# Check version
docker --version

# Test with hello-world container
docker run hello-world
```

**Expected output:**

```
Docker version 29.2.1, build 1234567
Hello from Docker!
This message shows that your installation appears to be working correctly.
```

### Step 9: Enable Docker on Boot

```bash
sudo systemctl enable docker
sudo systemctl enable containerd
```

### Quick Verification Script

```bash
echo "=== Docker Version ===" && docker --version
echo "=== Docker Service ===" && sudo systemctl is-active docker
echo "=== Docker Test ===" && docker run --rm hello-world | head -5
```

---

## Part 2: Set Up n8n Data Directory

### Step 1: Create Data Directory

```bash
mkdir -p ~/n8n_data
```

### Step 2: Set Permissions

```bash
sudo chown -R $USER:$USER ~/n8n_data
chmod 755 ~/n8n_data
```

### Step 3: Verify

```bash
ls -la ~ | grep n8n_data
```

Expected output:
```
drwxr-xr-x  2 smasetty smasetty 4096 Feb 15 xx:xx n8n_data
```

---

## Part 3: Run n8n Container

### Start n8n

```bash
docker run -d --restart unless-stopped \
  --name n8n \
  -p 5678:5678 \
  -e GENERIC_TIMEZONE="Asia/Kolkata" \
  -e TZ="Asia/Kolkata" \
  -v /home/smasetty/n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

### Command Breakdown

| Flag | Meaning |
|------|---------|
| `-d` | Run detached (background) |
| `--restart unless-stopped` | Auto-restart on crash/reboot |
| `--name n8n` | Name the container "n8n" |
| `-p 5678:5678` | Map host port 5678 → container port 5678 |
| `-e GENERIC_TIMEZONE=...` | Set timezone for scheduled workflows |
| `-e TZ=...` | Set system timezone |
| `-v /home/smasetty/n8n_data:/home/node/.n8n` | Mount data directory |
| `docker.n8n.io/n8nio/n8n` | Official n8n image |

### Verify n8n is Running

```bash
# Check container status
docker ps

# Check logs
docker logs n8n

# Verify data mount
ls -la ~/n8n_data
```

### Access n8n UI

Open in browser:
```
http://192.168.68.102:5678
```

---

## Part 4: Docker Management Commands

### Container Management

```bash
# List running containers
docker ps

# List all containers (including stopped)
docker ps -a

# Stop n8n
docker stop n8n

# Start n8n
docker start n8n

# Restart n8n
docker restart n8n

# Remove n8n container
docker rm n8n

# View n8n logs
docker logs n8n

# Follow n8n logs (live)
docker logs -f n8n

# Enter n8n container shell
docker exec -it n8n /bin/sh
```

### Image Management

```bash
# List images
docker images

# Pull latest n8n image
docker pull docker.n8n.io/n8nio/n8n

# Remove unused images
docker image prune
```

### Storage Management

```bash
# Check Docker disk usage
docker system df

# Detailed breakdown
docker system df -v

# Clean up unused resources
docker system prune
```

---

## Part 5: Update n8n

```bash
# Pull latest image
docker pull docker.n8n.io/n8nio/n8n

# Stop and remove current container
docker stop n8n
docker rm n8n

# Start with new image
docker run -d --restart unless-stopped \
  --name n8n \
  -p 5678:5678 \
  -e GENERIC_TIMEZONE="Asia/Kolkata" \
  -e TZ="Asia/Kolkata" \
  -v /home/smasetty/n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

> **Note:** Your workflows and credentials are preserved in `~/n8n_data`

---

## Part 6: Troubleshooting

### Container Won't Start

```bash
# Check logs for errors
docker logs n8n

# Check if port is in use
sudo lsof -i :5678

# Check container status
docker ps -a
```

### Permission Issues

```bash
# Fix data directory permissions
sudo chown -R 1000:1000 ~/n8n_data
```

### Can't Access UI from Windows

1. Check Pi firewall:
   ```bash
   sudo ufw status
   ```

2. Verify n8n is running:
   ```bash
   docker ps | grep n8n
   ```

3. Test locally on Pi:
   ```bash
   curl http://localhost:5678
   ```

4. Check connectivity from Windows:
   ```cmd
   ping 192.168.68.102
   ```

---

## Docker Concepts Reference

### Images vs Containers

| Concept | Description |
|---------|-------------|
| **Image** | Read-only template (like a class) |
| **Container** | Running instance of an image (like an object) |
| **Layer** | Incremental filesystem change in an image |
| **Volume** | Persistent storage outside container |

### Where Docker Stores Data

```
/var/lib/docker/
├── overlay2/       # Image layers and container filesystems
├── image/          # Image metadata
├── containers/     # Container configs and logs
├── volumes/        # Named volumes
└── network/        # Network configs
```

### OverlayFS & Copy-on-Write

- Image layers are **read-only**
- Each container has a **writable layer** on top
- Writes use **copy-on-write** (COW) — original layers unchanged
- Multiple containers can share the same image layers

---

## Quick Reference

| Task | Command |
|------|---------|
| Start n8n | `docker start n8n` |
| Stop n8n | `docker stop n8n` |
| View logs | `docker logs n8n` |
| Restart n8n | `docker restart n8n` |
| Update n8n | Pull new image, recreate container |
| Access UI | http://192.168.68.102:5678 |
| Data location | `/home/smasetty/n8n_data` |
