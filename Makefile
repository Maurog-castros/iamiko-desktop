# IAMIKO Desktop Makefile
# Comandos para desarrollo y build

.PHONY: help install dev build build-win pack make clean test lint

help:
	@echo "IAMIKO Desktop - Comandos disponibles:"
	@echo ""
	@echo "  install      - Instalar dependencias"
	@echo "  dev          - Iniciar modo desarrollo"
	@echo "  build        - Build completo"
	@echo "  build-win    - Build para Windows"
	@echo "  pack         - Pack sin installer"
	@echo "  make         - Crear installer Windows"
	@echo "  test         - Ejecutar tests"
	@echo "  lint         - Ejecutar linter"
	@echo "  clean        - Limpiar build outputs"
	@echo ""

install:
	@echo "=== Instalando dependencias ==="
	npm install
	@echo "✓ Dependencias instaladas"

dev:
	@echo "=== Iniciando modo desarrollo ==="
	npm run dev

build:
	@echo "=== Build completo ==="
	npm run build

build-win:
	@echo "=== Build para Windows ==="
	npm run build:win

pack:
	@echo "=== Creando pack (sin installer) ==="
	npm run pack

make:
	@echo "=== Creando installer Windows ==="
	npm run make

test:
	@echo "=== Ejecutando tests ==="
	npm run test

lint:
	@echo "=== Ejecutando linter ==="
	npm run lint

clean:
	@echo "=== Limpiando outputs ==="
	if exist dist rmdir /s /q dist
	if exist node_modules rmdir /s /q node_modules
	@echo "✓ Limpieza completada"

# Comandos combinados
setup: install
	@echo "=== Setup completo ==="
	@echo "Proyecto listo para desarrollo"

full-build: build make
	@echo "=== Build completo con installer ==="
	@echo "Installer creado en dist/"
