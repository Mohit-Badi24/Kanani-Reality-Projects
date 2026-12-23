import { Star } from 'lucide-react'
import API from "./api";
import { useState } from "react";


function AddContact({ onCancel, onContactSaved, contact }) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [formData, setFormData] = useState({
      name: contact?.name || "",
      email: contact?.email || "",
      phone: contact?.phone || "",
      address: contact?.address || "",
      category: contact?.category || "family",
      favorite: contact?.favorite || false
    });

    const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData({
        ...formData,
        [name]: type === "checkbox" ? checked : value
    });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (isSubmitting) return;

        setIsSubmitting(true);
        setErrorMessage("");

        try {
            if (contact) {
              await API.patch(`/contacts/${contact._id}`, formData);
            } else {
              await API.post("/contacts", formData);
            }

            await onContactSaved();
            onCancel();
        } catch (error) {
            setErrorMessage(error.response?.data?.message || "Unable to save this contact.");
        } finally {
            setIsSubmitting(false);
        }
    };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl max-h-[calc(100vh-2rem)] overflow-y-auto bg-white rounded-xl shadow-xl">
        <div className="px-6 py-8">
          <h2 className="text-xl font-semibold mb-4">{contact ? "Edit Contact" : "Add New Contact"}</h2>
          <p className="text-gray-600 mb-4">{contact ? "Update the contact details." : "Create a new contact in your address book."}</p>
          {errorMessage && (
            <p className="mb-4 rounded-lg bg-red-100 px-4 py-2 text-red-700">{errorMessage}</p>
          )}
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">
                Full Name
            </label>
            <input
                type="text"
                id="fullName"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter full name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
            />
            </div>      
            <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
                </label>
                <input
                type="email"
                id="email"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter email address"
                name="email"
                value={formData.email}
                onChange={handleChange}
            />
            </div>
            <div>
            <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-1">
                Address
            </label>
            <input
                type="text"
                id="address"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter address"
                name="address"
                value={formData.address}
                onChange={handleChange}
            />
            </div>
            <div>
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                Phone Number    
            </label>
                <input
                type="tel"
                id="phone"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter phone number"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                required
            />
            </div>
            <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
                Category
                </label>
                <select
                id="category"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                name="category"
                value={formData.category}
                onChange={handleChange}
                >
                <option value="">Select a category</option>
                <option value="family">Family</option>
                <option value="friends">Friends</option>
                <option value="work">Work</option>
                <option value="other">Other</option>
                </select>
            </div>
            <div className="flex items-center space-x-2">
            <input type="checkbox" id="favorite" className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" name="favorite"
                checked={formData.favorite}
                onChange={handleChange} />
            <label htmlFor="favorite" className="flex items-center gap-1 text-sm font-medium text-gray-700">
                <Star aria-hidden="true" className="h-4 w-4 text-yellow-500" />
                Mark as Favorite
            </label>
            </div>
            <div className="flex justify-end space-x-4">
            <button
                type="button"
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                onClick={onCancel}
                
            >
                Cancel
            </button>
            <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
            >
                {isSubmitting ? "Saving..." : contact ? "Update Contact" : "Save Contact"}
            </button>
            </div>
          </form>
        </div>
      </div>    
    </div>
  )
}

export default AddContact