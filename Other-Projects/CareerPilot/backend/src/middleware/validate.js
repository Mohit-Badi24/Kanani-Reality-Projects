import mongoose from "mongoose";
import { AppError } from "../utils/AppError.js";

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const flattened = result.error.flatten();
      return next(
        new AppError("Validation failed", 400, {
          formErrors: flattened.formErrors,
          fieldErrors: flattened.fieldErrors,
        })
      );
    }
    req.body = result.data;
    return next();
  };
}

export function validateObjectId(paramName = "id") {
  return (req, _res, next) => {
    const id = req.params[paramName];
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError(`Invalid ${paramName} parameter`, 400));
    }
    return next();
  };
}
