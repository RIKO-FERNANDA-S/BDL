<?php
require "db.php";

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(["error" => "Method tidak diizinkan"]);
    exit;
}

$batchSql = "SELECT b.*, r.kode_region, r.nama_region, s.nama_status
             FROM BATCH b
             JOIN REGION r ON b.region_id = r.region_id
             JOIN STATUS_BARANG s ON b.status_id = s.status_id
             ORDER BY b.batch_id DESC";
$batches = $conn->query($batchSql)->fetch_all(MYSQLI_ASSOC);

$produkSql = "SELECT * FROM PRODUK ORDER BY product_id ASC";
$products = $conn->query($produkSql)->fetch_all(MYSQLI_ASSOC);

echo json_encode([
    "batches" => $batches,
    "products" => $products
]);
