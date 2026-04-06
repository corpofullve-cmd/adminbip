<?php
$licenseKey = 'REEMPLAZA_CON_TU_LICENSE_KEY';
$domain = $_SERVER['HTTP_HOST'] ?? 'unknown-domain';
$endpoint = 'http://localhost:3000/api/verify';
$apiToken = 'change-this-api-token';

$payload = json_encode([
    'license_key' => $licenseKey,
    'domain' => $domain,
]);

$ch = curl_init($endpoint);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'X-Auth-Token: ' . $apiToken,
    ],
    CURLOPT_POSTFIELDS => $payload,
    CURLOPT_TIMEOUT => 10,
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($response === false || $curlError) {
    exit('No fue posible validar la licencia en este momento.');
}

$data = json_decode($response, true);

if ($httpCode !== 200 || empty($data['authorized'])) {
    exit('Este sitio ha sido suspendido o la licencia no es válida.');
}
