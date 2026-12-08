<?php
require "db.php";

if ($_SERVER['REQUEST_METHOD'] !== 'PATCH' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method tidak diizinkan"]);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
$order_id  = (int)($input['order_id'] ?? 0);
$metode_id = (int)($input['metode_id'] ?? 0);
$status    = $input['status_payment'] ?? 'PAID';

if ($order_id <= 0 || $metode_id <= 0) {
    http_response_code(400);
    echo json_encode(["error" => "order_id dan metode_id wajib diisi"]);
    exit;
}

$check = $conn->prepare("SELECT order_id FROM PESANAN WHERE order_id = ? LIMIT 1");
$check->bind_param("i", $order_id);
$check->execute();
if (!$check->get_result()->fetch_assoc()) {
    http_response_code(404);
    echo json_encode(["error" => "Pesanan tidak ditemukan"]);
    exit;
}

$stmt = $conn->prepare("UPDATE PESANAN SET metode_id = ?, status_payment = ? WHERE order_id = ?");
$stmt->bind_param("isi", $metode_id, $status, $order_id);

if ($stmt->execute()) {
    echo json_encode([
        "message" => "Status pembayaran berhasil diperbarui",
        "order_id" => $order_id,
        "metode_id" => $metode_id,
        "status_payment" => $status
    ]);
} else {
    http_response_code(500);
    echo json_encode(["error" => "Gagal memperbarui status pembayaran: " . $conn->error]);
}
