import Contact from '../models/Contact.js';

export const createContact = async (req, res, next) => {
  try {
    const { name, email, phone, address, category, favorite } = req.body;
    const contact = new Contact({ name, email, phone, address, category, favorite });
    await contact.save();
    res.status(201).json(contact);
  } catch (error) {
    next(error);
  }
};

export const getContacts = async (req, res, next) => {
  try {
    const contacts = await Contact.find();
    res.status(200).json(contacts);
  } catch (error) {
    next(error);
  }
};

export const updateContact = async (req, res, next) => {
   try {
    const { id } = req.params;

    const contact = await Contact.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!contact) {
      return res.status(404).json({
        message: "Contact not found"
      });
    }

    res.status(200).json(contact);

  } catch (error) {
    next(error);
  }
};



export const deleteContact = async (req, res, next) => {
  try {
    const { id } = req.params;
    const contact = await Contact.findByIdAndDelete(id);

    if (!contact) {
      return res.status(404).json({
        message: "Contact not found"
      });
    }

    res.status(200).json(contact);
  } catch (error) {
    next(error);
  }
};

