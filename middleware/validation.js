const Joi = require("joi");

const validate = (schema) => (req, res, next) => {
  const { error } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    const errors = error.details.map(d => d.message.replace(/"/g, ""));
    return res.status(400).json({ success: false, message: errors[0], errors });
  }
  next();
};

const registerSchema = Joi.object({
  name:            Joi.string().min(2).max(50).required(),
  email:           Joi.string().email().required(),
  phone:           Joi.string().optional().allow(""),  // ← removed strict pattern
  password:        Joi.string().min(6).required(),
  confirmPassword: Joi.string().valid(Joi.ref("password")).required().messages({
    "any.only": "Passwords do not match"
  })
});

const loginSchema = Joi.object({
  email:    Joi.string().email().required(),
  password: Joi.string().required()
});

const seatTypes = ["lower", "middle", "upper", "side_lower", "side_upper"];

const createSwapSchema = Joi.object({
  pnr:             Joi.string().pattern(/^\d{10}$/).required().messages({
    "string.pattern.base": "PNR must be exactly 10 digits"
  }),
  trainNumber:     Joi.string().required(),
  trainName:       Joi.string().optional().allow(""),
  journeyDate:     Joi.date().required(),
  fromStation:     Joi.string().optional().allow(""),
  toStation:       Joi.string().optional().allow(""),
  coach:           Joi.string().required(),
  seatNumber:      Joi.string().required(),
  seatType:        Joi.string().valid(...seatTypes).required(),
  desiredSeatType: Joi.string().valid(...seatTypes).required(),
  ticketStatus:    Joi.string().valid("confirmed", "rac", "waiting").default("confirmed"),
  notes:           Joi.string().max(200).optional().allow("")
});

module.exports = { validate, registerSchema, loginSchema, createSwapSchema };
