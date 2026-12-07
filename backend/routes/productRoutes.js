const express = require("express");
const mongoose = require("mongoose");

const Product = require("../models/Product");

const {
    protect,
    adminOnly
} = require("../middleware/authMiddleware");

const router = express.Router();

/* =====================================================
   HELPER FUNCTIONS
===================================================== */

// Support old database records that use isNew.
function normalizeProduct(product) {
    const data = product.toObject
        ? product.toObject()
        : { ...product };

    const isNewArrival =
        data.isNewArrival !== undefined
            ? data.isNewArrival
            : Boolean(data.isNew);

    delete data.isNew;

    return {
        ...data,
        isNewArrival
    };
}

// Strict Boolean validation.
function parseBoolean(value) {
    if (value === true || value === "true") {
        return true;
    }

    if (value === false || value === "false") {
        return false;
    }

    return null;
}

// Accept the new field and temporarily support
// the old frontend field.
function getNewArrivalValue(body) {
    if (body.isNewArrival !== undefined) {
        return body.isNewArrival;
    }

    return body.isNew;
}

/* =====================================================
   GET ALL PRODUCTS
   PUBLIC
   GET /api/products
===================================================== */

router.get("/", async (req, res) => {
    try {
        const products = await Product.find()
            .sort({ createdAt: -1 })
            .lean();

        const formattedProducts =
            products.map(normalizeProduct);

        return res.status(200).json(formattedProducts);
    }

    catch (error) {
        console.error("GET PRODUCTS ERROR:", error);

        return res.status(500).json({
            message: "Failed to fetch products."
        });
    }
});

/* =====================================================
   GET SINGLE PRODUCT
   PUBLIC
   GET /api/products/:id
===================================================== */

router.get("/:id", async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "Invalid product ID."
            });
        }

        const product = await Product.findById(
            req.params.id
        ).lean();

        if (!product) {
            return res.status(404).json({
                message: "Product not found."
            });
        }

        return res.status(200).json(
            normalizeProduct(product)
        );
    }

    catch (error) {
        console.error("GET SINGLE PRODUCT ERROR:", error);

        return res.status(500).json({
            message: "Failed to fetch product."
        });
    }
});

/* =====================================================
   CREATE PRODUCT
   ADMIN ONLY
   POST /api/products
===================================================== */

router.post(
    "/",
    protect,
    adminOnly,
    async (req, res) => {
        try {
            const {
                name,
                category,
                type,
                price,
                stock,
                sizes,
                description,
                image,
                featured,
                sale
            } = req.body;

            const newArrivalValue =
                getNewArrivalValue(req.body);

            // REQUIRED FIELDS

            if (
                typeof name !== "string" ||
                !name.trim()
            ) {
                return res.status(400).json({
                    message: "Product name is required."
                });
            }

            if (!category) {
                return res.status(400).json({
                    message: "Product category is required."
                });
            }

            if (price === undefined || price === "") {
                return res.status(400).json({
                    message: "Product price is required."
                });
            }

            // CATEGORY

            const cleanCategory =
                String(category).trim().toLowerCase();

            if (
                cleanCategory !== "men" &&
                cleanCategory !== "women"
            ) {
                return res.status(400).json({
                    message: "Category must be men or women."
                });
            }

            // PRICE

            const cleanPrice = Number(price);

            if (
                !Number.isFinite(cleanPrice) ||
                cleanPrice < 0
            ) {
                return res.status(400).json({
                    message: "Please enter a valid price."
                });
            }

            // STOCK

            const cleanStock =
                stock === undefined || stock === ""
                    ? 0
                    : Number(stock);

            if (
                !Number.isSafeInteger(cleanStock) ||
                cleanStock < 0
            ) {
                return res.status(400).json({
                    message: "Stock must be a non-negative whole number."
                });
            }

            // SIZES

            let cleanSizes = [];

            if (sizes !== undefined) {
                if (!Array.isArray(sizes)) {
                    return res.status(400).json({
                        message: "Sizes must be an array."
                    });
                }

                cleanSizes = sizes
                    .map(size => String(size).trim())
                    .filter(size => size.length > 0);
            }

            // BOOLEAN VALUES

            const cleanIsNewArrival =
                newArrivalValue === undefined
                    ? false
                    : parseBoolean(newArrivalValue);

            const cleanFeatured =
                featured === undefined
                    ? false
                    : parseBoolean(featured);

            const cleanSale =
                sale === undefined
                    ? false
                    : parseBoolean(sale);

            if (
                cleanIsNewArrival === null ||
                cleanFeatured === null ||
                cleanSale === null
            ) {
                return res.status(400).json({
                    message: "Invalid Boolean product value."
                });
            }

            // PRODUCT DATA

            const productData = {
                name: name.trim(),

                category: cleanCategory,

                type: type
                    ? String(type).trim()
                    : "Clothing",

                price: cleanPrice,

                stock: cleanStock,

                sizes: cleanSizes,

                description: description
                    ? String(description).trim()
                    : "",

                image: image
                    ? String(image).trim()
                    : "",

                isNewArrival: cleanIsNewArrival,

                featured: cleanFeatured,

                sale: cleanSale
            };

            // CREATE PRODUCT

            const product = await Product.create(productData);

            console.log(
                "PRODUCT CREATED:",
                product._id
            );

            return res.status(201).json({
                success: true,

                message: "Product created successfully.",

                product: normalizeProduct(product)
            });
        }

        catch (error) {
            console.error("CREATE PRODUCT ERROR:", error);

            if (error.name === "ValidationError") {
                return res.status(400).json({
                    success: false,
                    message: "Product validation failed.",
                    details: Object.values(error.errors).map(
                        item => item.message
                    )
                });
            }

            return res.status(500).json({
                success: false,
                message: "Failed to create product."
            });
        }
    }
);

/* =====================================================
   UPDATE PRODUCT
   ADMIN ONLY
   PUT /api/products/:id
===================================================== */

router.put(
    "/:id",
    protect,
    adminOnly,
    async (req, res) => {
        try {
            if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
                return res.status(400).json({
                    message: "Invalid product ID."
                });
            }

            const existingProduct = await Product.findById(
                req.params.id
            );

            if (!existingProduct) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            const updateData = {};

            // NAME

            if (req.body.name !== undefined) {
                if (
                    typeof req.body.name !== "string" ||
                    !req.body.name.trim()
                ) {
                    return res.status(400).json({
                        message: "Invalid product name."
                    });
                }

                updateData.name = req.body.name.trim();
            }

            // CATEGORY

            if (req.body.category !== undefined) {
                const category =
                    String(req.body.category)
                        .trim()
                        .toLowerCase();

                if (
                    category !== "men" &&
                    category !== "women"
                ) {
                    return res.status(400).json({
                        message: "Category must be men or women."
                    });
                }

                updateData.category = category;
            }

            // TYPE

            if (req.body.type !== undefined) {
                updateData.type =
                    String(req.body.type).trim();
            }

            // PRICE

            if (req.body.price !== undefined) {
                const price = Number(req.body.price);

                if (
                    !Number.isFinite(price) ||
                    price < 0
                ) {
                    return res.status(400).json({
                        message: "Please enter a valid price."
                    });
                }

                updateData.price = price;
            }

            // STOCK

            if (req.body.stock !== undefined) {
                const stock = Number(req.body.stock);

                if (
                    !Number.isSafeInteger(stock) ||
                    stock < 0
                ) {
                    return res.status(400).json({
                        message: "Stock must be a non-negative whole number."
                    });
                }

                updateData.stock = stock;
            }

            // SIZES

            if (req.body.sizes !== undefined) {
                if (!Array.isArray(req.body.sizes)) {
                    return res.status(400).json({
                        message: "Sizes must be an array."
                    });
                }

                updateData.sizes = req.body.sizes
                    .map(size => String(size).trim())
                    .filter(size => size.length > 0);
            }

            // DESCRIPTION

            if (req.body.description !== undefined) {
                updateData.description =
                    String(req.body.description).trim();
            }

            // IMAGE

            if (req.body.image !== undefined) {
                updateData.image =
                    String(req.body.image).trim();
            }

            // NEW ARRIVAL
            // Supports both old and new frontend field names.

            const newArrivalValue =
                getNewArrivalValue(req.body);

            if (newArrivalValue !== undefined) {
                const cleanValue =
                    parseBoolean(newArrivalValue);

                if (cleanValue === null) {
                    return res.status(400).json({
                        message: "Invalid new arrival value."
                    });
                }

                updateData.isNewArrival = cleanValue;
            }

            // FEATURED

            if (req.body.featured !== undefined) {
                const cleanValue =
                    parseBoolean(req.body.featured);

                if (cleanValue === null) {
                    return res.status(400).json({
                        message: "Invalid featured value."
                    });
                }

                updateData.featured = cleanValue;
            }

            // SALE

            if (req.body.sale !== undefined) {
                const cleanValue =
                    parseBoolean(req.body.sale);

                if (cleanValue === null) {
                    return res.status(400).json({
                        message: "Invalid sale value."
                    });
                }

                updateData.sale = cleanValue;
            }

            // UPDATE PRODUCT

            const product = await Product.findByIdAndUpdate(
                req.params.id,
                updateData,
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!product) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            console.log(
                "PRODUCT UPDATED:",
                product._id
            );

            return res.status(200).json({
                success: true,

                message: "Product updated successfully.",

                product: normalizeProduct(product)
            });
        }

        catch (error) {
            console.error("UPDATE PRODUCT ERROR:", error);

            if (error.name === "ValidationError") {
                return res.status(400).json({
                    success: false,
                    message: "Product validation failed."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Failed to update product."
            });
        }
    }
);

/* =====================================================
   DELETE PRODUCT
   ADMIN ONLY
   DELETE /api/products/:id
===================================================== */

router.delete(
    "/:id",
    protect,
    adminOnly,
    async (req, res) => {
        try {
            if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
                return res.status(400).json({
                    message: "Invalid product ID."
                });
            }

            const product = await Product.findById(
                req.params.id
            );

            if (!product) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            await Product.findByIdAndDelete(
                req.params.id
            );

            console.log(
                "PRODUCT DELETED:",
                product._id
            );

            return res.status(200).json({
                success: true,
                message: "Product deleted successfully."
            });
        }

        catch (error) {
            console.error("DELETE PRODUCT ERROR:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to delete product."
            });
        }
    }
);

/* =====================================================
   EXPORT ROUTER
===================================================== */

module.exports = router;