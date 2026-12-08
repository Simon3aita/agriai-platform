<?php
header('Content-Type: application/json; charset=UTF-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Metodo non consentito.']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $data = $_POST;
}

// Honeypot anti-spam
if (!empty($data['website'])) {
    echo json_encode(['ok' => true]);
    exit;
}

$nome     = trim((string)($data['nome'] ?? ''));
$azienda  = trim((string)($data['azienda'] ?? ''));
$telefono = trim((string)($data['telefono'] ?? ''));
$email    = trim((string)($data['email'] ?? ''));
$citta    = trim((string)($data['citta'] ?? ''));
$note     = trim((string)($data['note'] ?? ''));

if ($nome === '' || $azienda === '' || $telefono === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Compila tutti i campi obbligatori con un indirizzo email valido.']);
    exit;
}

$to = 'aigrario27@gmail.com';
$subject = '=?UTF-8?B?' . base64_encode("Richiesta Demo AiGrario — {$azienda}") . '?=';
$body = "Nuova richiesta di Demo in Azienda dal sito aigrario.it\n"
      . "=====================================================\n\n"
      . "Nome e Cognome : {$nome}\n"
      . "Azienda        : {$azienda}\n"
      . "Telefono       : {$telefono}\n"
      . "Email          : {$email}\n"
      . "Città / Prov.  : " . ($citta !== '' ? $citta : '—') . "\n"
      . "Note           : " . ($note !== '' ? $note : '—') . "\n\n"
      . "Data invio     : " . date('d/m/Y H:i:s') . "\n";

$safeEmail = str_replace(["\r", "\n"], '', $email);
$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'From: AiGrario Sito <noreply@aigrario.it>',
    "Reply-To: {$safeEmail}",
    'X-Mailer: PHP/' . phpversion(),
];

$sent = @mail($to, $subject, $body, implode("\r\n", $headers));

if ($sent) {
    echo json_encode(['ok' => true]);
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Invio temporaneamente non riuscito. Riprova tra poco.']);
}
