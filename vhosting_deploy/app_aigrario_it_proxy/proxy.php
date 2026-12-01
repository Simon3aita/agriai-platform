<?php
/**
 * AiGrario — Reverse Proxy HTTPS Trasparente (PHP 8.4 su VHosting Plesk)
 * Collega https://app.aigrario.it al backend FastAPI sul Raspberry Pi via Tailscale Funnel.
 */
declare(strict_types=1);

// Indirizzo upstream del backend AiGrario sul Raspberry Pi (Tailscale Funnel su porta 443)
const UPSTREAM_BASE = 'https://raspberrypilocal.tail7d4a7d.ts.net/aigrario';
const PROXY_TIMEOUT = 60;

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$requestUri = $_SERVER['REQUEST_URI'] ?? '/';

// Evita loop se chiamato direttamente su /proxy.php
if (str_starts_with($requestUri, '/proxy.php')) {
    $requestUri = substr($requestUri, strlen('/proxy.php')) ?: '/';
}

$targetUrl = rtrim(UPSTREAM_BASE, '/') . $requestUri;

// Costruisci gli header da inoltrare all'upstream
$forwardHeaders = [];
$skipRequestHeaders = [
    'host', 'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
    'te', 'trailers', 'transfer-encoding', 'upgrade', 'content-length', 'accept-encoding'
];

if (function_exists('getallheaders')) {
    foreach (getallheaders() as $name => $value) {
        $lower = strtolower($name);
        if (in_array($lower, $skipRequestHeaders, true)) {
            continue;
        }
        $forwardHeaders[] = $name . ': ' . $value;
    }
} else {
    foreach ($_SERVER as $k => $v) {
        if (str_starts_with($k, 'HTTP_')) {
            $name = str_replace('_', '-', substr($k, 5));
            $lower = strtolower($name);
            if (in_array($lower, $skipRequestHeaders, true)) {
                continue;
            }
            $forwardHeaders[] = $name . ': ' . $v;
        }
    }
    if (!empty($_SERVER['CONTENT_TYPE'])) {
        $forwardHeaders[] = 'Content-Type: ' . $_SERVER['CONTENT_TYPE'];
    }
}

// Assicura il passaggio di Authorization su PHP-FPM/FastCGI
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
if ($authHeader !== '') {
    $hasAuth = false;
    foreach ($forwardHeaders as $h) {
        if (stripos($h, 'authorization:') === 0) {
            $hasAuth = true;
            break;
        }
    }
    if (!$hasAuth) {
        $forwardHeaders[] = 'Authorization: ' . $authHeader;
    }
}

$publicHost = $_SERVER['HTTP_HOST'] ?? 'app.aigrario.it';
$forwardHeaders[] = 'X-Forwarded-Host: ' . $publicHost;
$forwardHeaders[] = 'X-Forwarded-Proto: https';
if (!empty($_SERVER['REMOTE_ADDR'])) {
    $forwardHeaders[] = 'X-Forwarded-For: ' . $_SERVER['REMOTE_ADDR'];
}
// Evita compressione doppia / chunked mismatch
$forwardHeaders[] = 'Accept-Encoding: identity';

$rawBody = file_get_contents('php://input');

$ch = curl_init($targetUrl);
$responseHeaders = [];

curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST  => $method,
    CURLOPT_HTTPHEADER     => $forwardHeaders,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_CONNECTTIMEOUT => 12,
    CURLOPT_TIMEOUT        => PROXY_TIMEOUT,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$responseHeaders): int {
        $len = strlen($headerLine);
        $trimmed = trim($headerLine);
        if ($trimmed !== '' && str_contains($trimmed, ':')) {
            $responseHeaders[] = $trimmed;
        }
        return $len;
    },
]);

if ($method === 'HEAD') {
    curl_setopt($ch, CURLOPT_NOBODY, true);
} elseif ($rawBody !== false && $rawBody !== '' && $method !== 'GET') {
    curl_setopt($ch, CURLOPT_POSTFIELDS, $rawBody);
}

$body = curl_exec($ch);
$curlErrNo = curl_errno($ch);
$curlErr = curl_error($ch);
$httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($curlErrNo !== 0 || $body === false) {
    http_response_code(503);
    header('Content-Type: text/html; charset=UTF-8');
    echo '<!DOCTYPE html><html lang="it"><head><meta charset="UTF-8"><title>AiGrario — Server in riavvio</title>'
        . '<style>body{background:#06140D;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;}'
        . '.box{background:#0E261B;border:1px solid #1E4E38;border-radius:16px;padding:32px;max-width:460px;text-align:center;}'
        . 'h1{margin:0 0 12px;font-size:22px;}span{color:#10B981;}p{color:#94A3B8;font-size:14px;line-height:1.5;}</style></head>'
        . '<body><div class="box"><h1>🌾 <span>Ai</span>Grario</h1>'
        . '<p>Il server gestionale è momentaneamente in riavvio o non raggiungibile. Riprova tra qualche secondo.</p>'
        . '<p style="font-size:11px;opacity:.65;">Dettaglio tecnico: ' . htmlspecialchars($curlErr, ENT_QUOTES, 'UTF-8') . '</p>'
        . '</div></body></html>';
    exit;
}

http_response_code($httpCode ?: 200);

$skipResponseHeaders = [
    'transfer-encoding', 'connection', 'keep-alive', 'content-length',
    'content-encoding', 'strict-transport-security', 'server'
];

foreach ($responseHeaders as $hdr) {
    [$name, $val] = explode(':', $hdr, 2);
    $lower = strtolower(trim($name));
    $val = trim($val);

    if (in_array($lower, $skipResponseHeaders, true)) {
        continue;
    }

    // Riscrive eventuali redirect assoluti dall'upstream verso app.aigrario.it
    if ($lower === 'location') {
        $val = str_replace(
            [UPSTREAM_BASE, 'https://raspberrypilocal.tail7d4a7d.ts.net/aigrario', 'http://127.0.0.1:8090'],
            'https://' . $publicHost,
            $val
        );
        header('Location: ' . $val, true);
        continue;
    }

    // Preserva tutti gli eventuali header Set-Cookie multipli
    if ($lower === 'set-cookie') {
        header('Set-Cookie: ' . $val, false);
        continue;
    }

    header($name . ': ' . $val, true);
}

echo $body;
