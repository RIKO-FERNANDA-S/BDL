<?php
require "db.php";

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $batchSql = "SELECT b.*, r.kode_region, r.nama_region, s.nama_status
                 FROM BATCH b
                 JOIN REGION r ON b.region_id = r.region_id
                 JOIN STATUS_BARANG s ON b.status_id = s.status_id
                 ORDER BY b.batch_id DESC";
    $batches = $conn->query($batchSql)->fetch_all(MYSQLI_ASSOC);

    $produkSql = "SELECT * FROM PRODUK ORDER BY product_id ASC";
    $products = $conn->query($produkSql)->fetch_all(MYSQLI_ASSOC);

    $metodeSql = "SELECT * FROM METODE_PAYMENT ORDER BY metode_id ASC";
    $paymentMethods = $conn->query($metodeSql)->fetch_all(MYSQLI_ASSOC);

    $statusSql = "SELECT * FROM STATUS_BARANG ORDER BY status_id ASC";
    $statuses = $conn->query($statusSql)->fetch_all(MYSQLI_ASSOC);

    echo json_encode([
        "batches" => $batches,
        "products" => $products,
        "payment_methods" => $paymentMethods,
        "statuses" => $statuses
    ]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);
    $namaBarang = trim($input['nama_barang'] ?? '');

    if ($namaBarang === '') {
        http_response_code(400);
        echo json_encode(["error" => "nama_barang wajib diisi"]);
        exit;
    }

    $stmt = $conn->prepare("INSERT INTO PRODUK (nama_barang) VALUES (?)");
    $stmt->bind_param("s", $namaBarang);
    if ($stmt->execute()) {
        http_response_code(201);
        echo json_encode([
            "message" => "Produk berhasil ditambahkan",
            "product_id" => $conn->insert_id,
            "nama_barang" => $namaBarang
        ]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Gagal menambahkan produk: " . $conn->error]);
    }
    exit;
}

http_response_code(405);
echo json_encode(["error" => "Method tidak diizinkan"]);
