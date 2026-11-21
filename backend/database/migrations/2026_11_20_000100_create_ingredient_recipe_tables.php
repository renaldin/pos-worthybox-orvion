<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Data Komposisi (bahan baku), resep produk + log versi resep, dan produksi.
 *
 * Semua jumlah bahan disimpan dalam SATUAN DASAR (gr / ml / pcs) sebagai decimal,
 * harga disimpan dalam Rupiah utuh, harga per satuan dasar sebagai decimal 4 digit.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ingredients', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->string('base_unit', 10);                       // gr | ml | pcs
            $table->decimal('package_qty', 14, 3);                 // isi per kemasan dalam satuan dasar (mis. 1000 gr)
            $table->unsignedBigInteger('package_price');           // harga per kemasan (mis. 26000)
            $table->decimal('cost_per_unit', 16, 4);               // harga per satuan dasar (mis. 26.0000 per gr)
            $table->decimal('stock', 14, 3)->default(0);           // stok dalam satuan dasar
            $table->decimal('min_stock', 14, 3)->default(0);
            $table->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $table->string('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();
            $table->index('name');
        });

        Schema::create('ingredient_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ingredient_id')->constrained()->restrictOnDelete();
            $table->string('type', 20);                            // initial | in | out | adjustment | production | price
            $table->decimal('qty', 14, 3);                         // bertanda: + masuk, - keluar
            $table->decimal('stock_before', 14, 3);
            $table->decimal('stock_after', 14, 3);
            $table->decimal('cost_per_unit', 16, 4)->nullable();   // harga per satuan saat kejadian
            $table->nullableMorphs('reference');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('note')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['ingredient_id', 'created_at']);
        });

        Schema::create('recipes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->unique()->constrained()->restrictOnDelete();
            $table->unsignedInteger('yield_qty')->default(1);      // 1 resep menghasilkan N unit produk
            $table->text('notes')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('recipe_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('recipe_id')->constrained()->cascadeOnDelete();
            $table->foreignId('ingredient_id')->constrained()->restrictOnDelete();
            $table->decimal('qty', 14, 3);                         // dalam satuan dasar bahan
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });

        // Log resep: snapshot lengkap setiap perubahan, TIDAK ikut terhapus saat resep dihapus.
        Schema::create('recipe_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('version');
            $table->string('action', 20);                          // created | updated | restored | deleted
            $table->json('snapshot');
            $table->unsignedBigInteger('total_cost');              // biaya 1 resep (batch)
            $table->unsignedBigInteger('unit_cost');               // HPP per unit produk
            $table->string('note')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['product_id', 'created_at']);
        });

        Schema::create('productions', function (Blueprint $table) {
            $table->id();
            $table->string('number', 30)->unique();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('recipe_version');
            $table->unsignedInteger('qty');                        // unit produk yang dihasilkan
            $table->unsignedBigInteger('total_cost');
            $table->unsignedBigInteger('unit_cost');
            $table->json('snapshot');                              // pemakaian bahan
            $table->string('note')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('produced_at')->useCurrent();
            $table->timestamps();
            $table->index(['product_id', 'produced_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('productions');
        Schema::dropIfExists('recipe_logs');
        Schema::dropIfExists('recipe_items');
        Schema::dropIfExists('recipes');
        Schema::dropIfExists('ingredient_movements');
        Schema::dropIfExists('ingredients');
    }
};
