import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 3,
        maxlength: 100
    },
    description: {
        type: String,

    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    category: {
        type: String,
        required: true
    },
    brand: {
        type: String,
        default: null
    },
    quantity: {
        type: Number,
        required: true,
        min: 1
    },
    instock: {
        type: Boolean,
        default: true   
    },
    createdAt: {
        type: Date,
        default: Date.now,
        timestamp: true
    },
    updatedAt: {
        type: Date,
        default: Date.now,
        timestamp: true
    }   
});

const Product = mongoose.model("Product", productSchema);
export default Product;