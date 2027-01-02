param(
    [switch]$InicializarHuella
)

$ErrorActionPreference = "Stop"

$backend = Split-Path -Parent $PSScriptRoot
$ubicacionCambiada = $false
$etapa = "Verificar instalacion"

$variables = @(
    "DB_HOST", "DB_PORT", "DB_NAME", "DB_USER",
    "DB_PASSWORD", "DB_SSL",
    "SRI_HABILITADO", "SRI_AMBIENTE", "SRI_PUNTO_EMISION_ID",
    "SRI_CERTIFICADO_RUTA", "SRI_CERTIFICADO_CLAVE",
    "SRI_CERTIFICADO_HUELLA_SHA256",
    "WORKER_HABILITADO", "WORKER_INTERVALO_MS",
    "WORKER_BLOQUEO_SEGUNDOS",
    "SMTP_HABILITADO", "SMTP_HOST", "SMTP_PUERTO",
    "SMTP_USUARIO", "SMTP_CLAVE", "SMTP_DESDE",
    "SMTP_DESTINATARIO_PRUEBAS", "SMTP_DESTINATARIOS_PRUEBAS"
)

try {
    $worker = Join-Path $backend "src\workers\sri.worker.js"

    if (-not (Test-Path -LiteralPath $worker)) {
        throw "No se encontro el archivo del worker"
    }

    $otroWorker = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object {
            $_.CommandLine -match 'src[\\/]workers[\\/]sri\.worker\.js'
        }

    if ($otroWorker) {
        throw "Ya existe un worker ejecutandose"
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host " HOSPITAL-LORENZO - WORKER NEON" -ForegroundColor Cyan
    Write-Host " AMBIENTE DE PRUEBAS" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    $etapa = "Configurar Neon"

    $env:DB_HOST = (Read-Host "Host directo de Neon").Trim().ToLowerInvariant()
    $env:DB_PORT = "5432"
    $env:DB_NAME = (Read-Host "Nombre de la base de datos").Trim()
    $env:DB_USER = (Read-Host "Usuario de Neon").Trim()

    $env:DB_PASSWORD = [System.Net.NetworkCredential]::new(
        "",
        (Read-Host "Contrasena de Neon" -AsSecureString)
    ).Password

    $env:DB_SSL = "true"

    if (
        $env:DB_HOST -notmatch '\.neon\.tech$' -or
        $env:DB_HOST -match '-pooler'
    ) {
        throw "Utiliza el host directo de Neon"
    }

    $etapa = "Configurar SRI"

    $env:SRI_HABILITADO = "true"
    $env:SRI_AMBIENTE = "1"
    $env:SRI_PUNTO_EMISION_ID = "1"

    $env:WORKER_HABILITADO = "true"
    $env:WORKER_INTERVALO_MS = "1500"
    $env:WORKER_BLOQUEO_SEGUNDOS = "300"

    $directorioCertificado = Join-Path $env:LOCALAPPDATA "Hospital-Lorenzo\certificados"

    $env:SRI_CERTIFICADO_RUTA = Join-Path $directorioCertificado "firma-pruebas.p12"

    $rutaHuella = Join-Path $directorioCertificado "firma-pruebas.sha256"

    if (-not (Test-Path -LiteralPath $env:SRI_CERTIFICADO_RUTA)) {
        throw "No se encontro el certificado electronico"
    }

    $env:SRI_CERTIFICADO_CLAVE = [System.Net.NetworkCredential]::new(
        "",
        (Read-Host "Contrasena de la firma electronica" -AsSecureString)
    ).Password

    $etapa = "Verificar certificado electronico"

    $certificados = [System.Security.Cryptography.X509Certificates.X509Certificate2Collection]::new()

    try {
        $certificados.Import(
            $env:SRI_CERTIFICADO_RUTA,
            $env:SRI_CERTIFICADO_CLAVE,
            [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet
        )

        $certificadosFirma = @(
            $certificados | Where-Object { $_.HasPrivateKey }
        )

        if ($certificadosFirma.Count -ne 1) {
            throw "No se encontro un unico certificado de firma"
        }

        $certificadoFirma = $certificadosFirma[0]

        if (
            (Get-Date) -lt $certificadoFirma.NotBefore -or
            (Get-Date) -gt $certificadoFirma.NotAfter
        ) {
            throw "El certificado no se encuentra vigente"
        }

        $sha256 = [System.Security.Cryptography.SHA256]::Create()

        try {
            $huella = [System.BitConverter]::ToString(
                $sha256.ComputeHash($certificadoFirma.RawData)
            ).Replace("-", "")
        }
        finally {
            $sha256.Dispose()
        }
    }
    finally {
        foreach ($certificado in $certificados) {
            $certificado.Dispose()
        }
    }

    if (-not (Test-Path -LiteralPath $rutaHuella)) {

        if (-not $InicializarHuella) {
            throw "Primera ejecucion: utiliza -InicializarHuella"
        }

        Write-Host "Confirma que utilizas el mismo certificado autorizado de las pruebas anteriores."

        $confirmacion = Read-Host "Escribe CONFIRMAR"

        if ($confirmacion -cne "CONFIRMAR") {
            throw "Inicializacion cancelada"
        }

        New-Item -ItemType File -Path $rutaHuella -Value $huella |
            Out-Null
    }

    $huellaEsperada = (Get-Content -LiteralPath $rutaHuella -Raw).Trim().ToUpperInvariant()

    if ($huellaEsperada -cne $huella) {
        throw "El certificado no coincide con la huella autorizada"
    }

    $env:SRI_CERTIFICADO_HUELLA_SHA256 = $huellaEsperada

    Write-Host "Certificado electronico verificado" -ForegroundColor Green

    $etapa = "Configurar correo electronico"

    $env:SMTP_HABILITADO = "true"
    $env:SMTP_HOST = "smtp.gmail.com"
    $env:SMTP_PUERTO = "465"

    $env:SMTP_USUARIO = (Read-Host "Tu correo Gmail").Trim().ToLowerInvariant()

    $env:SMTP_CLAVE = [System.Net.NetworkCredential]::new(
        "",
        (Read-Host "Contrasena de aplicacion de Gmail" -AsSecureString)
    ).Password

    $env:SMTP_DESDE = $env:SMTP_USUARIO

    $env:SMTP_DESTINATARIO_PRUEBAS = $env:SMTP_USUARIO

    $env:SMTP_DESTINATARIOS_PRUEBAS = ""

    $etapa = "Verificar conexion y configuraciones"

    Push-Location $backend
    $ubicacionCambiada = $true

    @'
import { pool } from './src/database/pool.js';
import { exigirConfiguracionFirmaSri } from './src/config/sri.config.js';
import { exigirConfiguracionCorreo } from './src/config/mail.config.js';
import nodemailer from 'nodemailer';

let cliente;
let transporte;

try {
    const host = pool.options.host;

    if (
        typeof host !== 'string' ||
        !host.endsWith('.neon.tech') ||
        host.includes('-pooler') ||
        pool.options.ssl?.rejectUnauthorized !== true
    ) {
        throw new Error('Conexion no permitida');
    }

    const sri = exigirConfiguracionFirmaSri();
    const correo = exigirConfiguracionCorreo();

    if (
        sri.SRI_AMBIENTE !== 1 ||
        sri.SRI_PUNTO_EMISION_ID !== 1 ||
        !correo.SMTP_HABILITADO
    ) {
        throw new Error('Configuracion de pruebas invalida');
    }

    cliente = await pool.connect();

    const socket = cliente.connection?.stream;

    if (!socket?.encrypted || !socket.authorized) {
        throw new Error('Conexion TLS no verificada');
    }

    const { rows } = await cliente.query(`
        SELECT
            tipo_comprobante,
            ultimo_secuencial
        FROM public.secuenciales_comprobantes
        WHERE punto_emision_id = 1
          AND ambiente = 1
          AND tipo_comprobante IN ('01', '04')
    `);

    const factura = rows.find(
        fila => fila.tipo_comprobante === '01'
    );

    const notaCredito = rows.find(
        fila => fila.tipo_comprobante === '04'
    );

    if (
        !factura ||
        !notaCredito ||
        Number(factura.ultimo_secuencial) < 4 ||
        Number(notaCredito.ultimo_secuencial) < 1
    ) {
        throw new Error('Secuenciales no validos');
    }

    const { rows: [estado] } = await cliente.query(`
        SELECT
            EXISTS (
                SELECT 1
                FROM public.comprobantes_electronicos
                WHERE ambiente = 1
                  AND punto_emision_id = 1
                  AND tipo_comprobante = '01'
                  AND secuencial = 4
            ) AS referencia,
            EXISTS (
                SELECT 1
                FROM public.comprobantes_electronicos
                WHERE ambiente <> 1
                   OR punto_emision_id <> 1
            ) AS otros
    `);

    if (!estado.referencia || estado.otros) {
        throw new Error('Base de pruebas incorrecta');
    }

    cliente.release();
    cliente = null;

    console.log('Conexion segura a Neon confirmada');
    console.log('Secuenciales de pruebas verificados');

    transporte = nodemailer.createTransport({
        host: correo.SMTP_HOST,
        port: correo.SMTP_PUERTO,
        secure: true,
        auth: {
            user: correo.SMTP_USUARIO,
            pass: correo.SMTP_CLAVE
        },
        tls: {
            rejectUnauthorized: true,
            minVersion: 'TLSv1.2'
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000,
        logger: false,
        debug: false
    });

    await transporte.verify();

    console.log('Conexion SMTP verificada');
    console.log('Configuracion del worker validada');

} catch {
    console.error('No se superaron las verificaciones previas');
    process.exitCode = 1;
} finally {
    cliente?.release();
    transporte?.close();
    await pool.end();
}
'@ | node --input-type=module

    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo iniciar el worker"
    }

    $etapa = "Ejecutar worker"

    Write-Host ""
    Write-Host "Iniciando procesamiento automatico..." -ForegroundColor Green
    Write-Host "Presiona Ctrl+C para detener el worker"
    Write-Host ""

    npm.cmd run worker
}
catch {
    Write-Host "Proceso detenido. Etapa: $etapa" -ForegroundColor Red
}
finally {
    if ($ubicacionCambiada) {
        Pop-Location
    }

    foreach ($variable in $variables) {
        Remove-Item "Env:$variable" -ErrorAction SilentlyContinue
    }

    Write-Host "Variables temporales eliminadas" -ForegroundColor Yellow
}