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

    $detailSql = "SELECT d.*, pr.nama_barang
                  FROM DETAIL_PESANAN d
                  JOIN PRODUK pr ON d.product_id = pr.product_id
                  ORDER BY d.detail_id ASC";
    $details = $conn->query($detailSql)->fetch_all(MYSQLI_ASSOC);

    $detailsByOrder = [];
    foreach ($details as $d) {
        $oid = (int)$d['order_id'];
        if (!isset($detailsByOrder[$oid])) {
            $detailsByOrder[$oid] = [];
        }
        $detailsByOrder[$oid][] = $d;
    }

    foreach ($rows as &$row) {
        $oid = (int)$row['order_id'];
        $row['items'] = $detailsByOrder[$oid] ?? [];
    }
    unset($row);

    echo json_encode(["orders" => $rows]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);

    $buyer_id   = (int)($input['buyer_id'] ?? 0);
    $nama_buyer = trim($input['nama_buyer'] ?? '');
    $batch_id   = (int)($input['batch_id'] ?? 0);
    $metode_id  = isset($input['metode_id']) && $input['metode_id'] !== null && $input['metode_id'] !== '' ? (int)$input['metode_id'] : null;
    $notes      = $input['notes'] ?? '';
    $items      = $input['items'] ?? [];

    if (($buyer_id <= 0 && $nama_buyer === '') || empty($items)) {
        http_response_code(400);
        echo json_encode(["error" => "buyer_id (atau nama_buyer) dan items wajib diisi"]);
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
        // Resolve buyer_id dari nama_buyer jika buyer_id belum disediakan
        if ($buyer_id <= 0) {
            $findBuyer = $conn->prepare("SELECT buyer_id FROM BUYER WHERE nama_buyer = ? LIMIT 1");
            $findBuyer->bind_param("s", $nama_buyer);
            $findBuyer->execute();
            $buyerRes = $findBuyer->get_result()->fetch_assoc();
            if ($buyerRes) {
                $buyer_id = (int)$buyerRes['buyer_id'];
            } else {
                $insBuyer = $conn->prepare("INSERT INTO BUYER (nama_buyer) VALUES (?)");
                $insBuyer->bind_param("s", $nama_buyer);
                $insBuyer->execute();
                $buyer_id = $conn->insert_id;
            }
        }

        // Resolve batch_id default ke batch terbaru jika tidak disediakan
        if ($batch_id <= 0) {
            $batchRes = $conn->query("SELECT batch_id FROM BATCH ORDER BY batch_id DESC LIMIT 1")->fetch_assoc();
            if (!$batchRes) {
                throw new Exception("Belum ada data BATCH di database");
            }
            $batch_id = (int)$batchRes['batch_id'];
        }

        $stmt = $conn->prepare("INSERT INTO PESANAN (buyer_id, batch_id, metode_id, total_harga, total_barang, status_payment, notes) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("iiiiiss", $buyer_id, $batch_id, $metode_id, $total_harga, $total_barang, $status_payment, $notes);
        $stmt->execute();
        $order_id = $conn->insert_id;

        $checkProd = $conn->prepare("SELECT product_id FROM PRODUK WHERE product_id = ? LIMIT 1");
        $findProdByName = $conn->prepare("SELECT product_id FROM PRODUK WHERE nama_barang = ? LIMIT 1");
        $insProd = $conn->prepare("INSERT INTO PRODUK (nama_barang) VALUES (?)");
        $stmtDetail = $conn->prepare("INSERT INTO DETAIL_PESANAN (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer) VALUES (?, ?, ?, ?, 1)");

        foreach ($items as $item) {
            $pid = (int)($item['product_id'] ?? 0);
            $namaBarang = trim($item['nama_barang'] ?? '');

            $validPid = 0;
            if ($pid > 0) {
                $checkProd->bind_param("i", $pid);
                $checkProd->execute();
                $found = $checkProd->get_result()->fetch_assoc();
                if ($found) {
                    $validPid = (int)$found['product_id'];
                }
            }

            if ($validPid <= 0) {
                if ($namaBarang === '') {
                    $namaBarang = 'Photocard #' . ($pid > 0 ? $pid : 'Item');
                }
                $findProdByName->bind_param("s", $namaBarang);
                $findProdByName->execute();
                $foundByName = $findProdByName->get_result()->fetch_assoc();
                if ($foundByName) {
                    $validPid = (int)$foundByName['product_id'];
                } else {
                    $insProd->bind_param("s", $namaBarang);
                    $insProd->execute();
                    $validPid = $conn->insert_id;
                }
            }

            $jml   = (int)$item['jumlah_barang'];
            $harga = (int)$item['harga_barang'];
            $stmtDetail->bind_param("iiii", $order_id, $validPid, $jml, $harga);
            $stmtDetail->execute();
        }

        $conn->commit();
        http_response_code(201);
        echo json_encode([
            "message" => "Pesanan berhasil dibuat",
            "order_id" => $order_id,
            "buyer_id" => $buyer_id,
            "batch_id" => $batch_id,
            "total_barang" => $total_barang,
            "total_harga" => $total_harga,
            "status_payment" => $status_payment
        ]);
    } catch (Throwable $e) {
        $conn->rollback();
        http_response_code(500);
        echo json_encode(["error" => "Gagal menyimpan pesanan: " . $e->getMessage()]);
    }
    exit;
}

http_response_code(405);
echo json_encode(["error" => "Method tidak diizinkan"]);
