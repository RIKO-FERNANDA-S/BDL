<?php
require "db.php";

if ($_SERVER['REQUEST_METHOD'] !== 'PATCH' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method tidak diizinkan"]);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
$batch_id  = (int)($input['batch_id'] ?? 0);
$status_id = (int)($input['status_id'] ?? 0);
$resi      = isset($input['resi']) ? $input['resi'] : null;

if ($batch_id <= 0 || $status_id <= 0) {
    http_response_code(400);
    echo json_encode(["error" => "batch_id dan status_id wajib diisi"]);
    exit;
}

$stmt = $conn->prepare("UPDATE BATCH SET status_id = ?, resi = ? WHERE batch_id = ?");
$stmt->bind_param("isi", $status_id, $resi, $batch_id);

if ($stmt->execute() && $stmt->affected_rows > 0) {
    echo json_encode([
        "message" => "Data batch berhasil diperbarui",
        "batch_id" => $batch_id,
        "status_id" => $status_id,
        "resi" => $resi
    ]);
} else {
    http_response_code(404);
    echo json_encode(["error" => "Batch tidak ditemukan atau tidak ada perubahan"]);
}
