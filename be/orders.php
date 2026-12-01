<?php
require "db.php";

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $sql = "SELECT p.*, b.nama_buyer, bt.no_batch, mp.nama_metode
            FROM PESANAN p
            JOIN BUYER b ON p.buyer_id = b.buyer_id
            JOIN BATCH bt ON p.batch_id = bt.batch_id
            LEFT JOIN METODE_PAYMENT mp ON p.metode_id = mp.metode_id
            ORDER BY p.order_id DESC";
    $rows = $conn->query($sql)->fetch_all(MYSQLI_ASSOC);
    echo json_encode(["orders" => $rows]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);

    $buyer_id   = (int)($input['buyer_id'] ?? 0);
    $batch_id   = (int)($input['batch_id'] ?? 0);
    $metode_id  = isset($input['metode_id']) && $input['metode_id'] !== null ? (int)$input['metode_id'] : null;
    $notes      = $input['notes'] ?? '';
    $items      = $input['items'] ?? [];

    if ($buyer_id <= 0 || $batch_id <= 0 || empty($items)) {
        http_response_code(400);
        echo json_encode(["error" => "buyer_id, batch_id, dan items wajib diisi"]);
        exit;
    }

    $total_barang = 0;
    $total_harga  = 0;
    foreach ($items as $item) {
        $jml   = (int)($item['jumlah_barang'] ?? 0);
        $harga = (int)($item['harga_barang'] ?? 0);
        if ($jml <= 0 || $harga < 0) {
            http_response_code(400);
            echo json_encode(["error" => "jumlah_barang atau harga_barang tidak valid"]);
            exit;
        }
        $total_barang += $jml;
        $total_harga  += ($jml * $harga);
    }

    $status_payment = $metode_id ? 'PAID' : 'UNPAID';

    $conn->begin_transaction();
    try {
        $stmt = $conn->prepare("INSERT INTO PESANAN (buyer_id, batch_id, metode_id, total_harga, total_barang, status_payment, notes) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("iiiiiss", $buyer_id, $batch_id, $metode_id, $total_harga, $total_barang, $status_payment, $notes);
        $stmt->execute();
        $order_id = $conn->insert_id;

        $stmtDetail = $conn->prepare("INSERT INTO DETAIL_PESANAN (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer) VALUES (?, ?, ?, ?, 1)");
        foreach ($items as $item) {
            $pid   = (int)$item['product_id'];
            $jml   = (int)$item['jumlah_barang'];
            $harga = (int)$item['harga_barang'];
            $stmtDetail->bind_param("iiii", $order_id, $pid, $jml, $harga);
            $stmtDetail->execute();
        }

        $conn->commit();
        http_response_code(201);
        echo json_encode([
            "message" => "Pesanan berhasil dibuat",
            "order_id" => $order_id,
            "total_barang" => $total_barang,
            "total_harga" => $total_harga,
            "status_payment" => $status_payment
        ]);
    } catch (Throwable $e) {
        $conn->rollback();
        http_response_code(500);
        echo json_encode(["error" => "Gagal menyimpan pesanan: " . $e->getMessage()]);
    }
}
