import express from 'express';

import { getAllProducts, getProductById, createProduct, updateProduct,partialUpdateProduct,deleteProduct} from '../controllers/productController.js';

const router = express.Router();

// Get all products
router.get('/', getAllProducts);

// Get a single product by ID
router.get('/:id', getProductById);

// Create a new product
router.post('/', createProduct);

// Update a product by ID
router.put('/:id', updateProduct);  

// Partially update a product by ID
router.patch('/:id', partialUpdateProduct);

// Delete a product by ID
router.delete('/:id', deleteProduct);


export default router;