import { useCallback, useEffect, useState } from 'react'
import './App.css'
import AddContact from './AddContact.jsx'
import API from "./api";
import { Pencil, Trash2 } from 'lucide-react'

function App() {
  const [showAddContact, setShowAddContact] = useState(false)
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedContact, setSelectedContact] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [deletingId, setDeletingId] = useState(null);

  const filteredContacts = contacts.filter((contact) =>
    contact.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fetchContacts = useCallback(async () => {
    try {
      const response = await API.get("/contacts");
      setContacts(response.data);
      return true;
    } catch (error) {
      setFeedback({
        type: "error",
        message: error.response?.data?.message || "Unable to load contacts."
      });
      return false;
    }
  }, []);

  useEffect(() => {
    API.get("/contacts")
      .then((response) => setContacts(response.data))
      .catch((error) => setFeedback({
        type: "error",
        message: error.response?.data?.message || "Unable to load contacts."
      }));
  }, []);

  const openAddContact = () => {
    setSelectedContact(null);
    setShowAddContact(true);
  };

  const openEditContact = (contact) => {
    setSelectedContact(contact);
    setShowAddContact(true);
  };

  const closeAddContact = () => {
    setShowAddContact(false);
    setSelectedContact(null);
  };

  const handleContactSaved = async () => {
    const refreshed = await fetchContacts();
    if (refreshed) {
      setFeedback({
        type: "success",
        message: selectedContact ? "Contact updated successfully." : "Contact added successfully."
      });
    }
  };

  const handleDelete = async (contact) => {
    if (!window.confirm(`Delete ${contact.name}?`)) return;

    setDeletingId(contact._id);
    setFeedback({ type: "", message: "" });

    try {
      await API.delete(`/contacts/${contact._id}`);
      const refreshed = await fetchContacts();
      if (refreshed) {
        setFeedback({
          type: "success",
          message: `${contact.name} was deleted successfully.`
        });
      }
    } catch (error) {
      setFeedback({
        type: "error",
        message: error.response?.data?.message || "Unable to delete this contact."
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>  
    <div className="min-h-screen bg-gray-50">
      {/* Header Section */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        <header className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">ContactHub</h1>
          <button className="bg-blue-600 text-white px-4 py-2 rounded-lg shadow-sm hover:bg-blue-700 transition" type="button" onClick={openAddContact}>
            Add Contact
          </button>
        </header>
        <h2 className="text-xl font-semibold mb-2">My Contacts</h2>
        <p className="mb-4 text-gray-600">Manage your contacts easily and efficiently.</p>
        <input type="text" value={searchTerm} placeholder="Search contacts..." className="w-full p-2 border rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500" onChange={(e) => setSearchTerm(e.target.value)} />
        {feedback.message && (
          <p className={`mb-4 rounded-lg px-4 py-2 ${feedback.type === "error" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
            {feedback.message}
          </p>
        )}
      </div>
      {/* Statistics Section */}
      <div className="max-w-6xl mx-auto px-4 py-1 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold mb-2">Total Contacts</h3>
          <p className="text-3xl font-bold">{contacts.length}</p>
          <h4 className="text-base font-medium mt-2 text-gray-500">All saved contacts</h4>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold mb-2">Favorites</h3>
          <p className="text-3xl font-bold">{contacts.filter((contact) => contact.favorite).length}</p>
          <h4 className="text-base font-medium mt-2 text-gray-500">Favorite contacts</h4>
        </div>
      </div>
      {/* Contacts List Section */}
      <div className="max-w-6xl mx-auto px-4 py-8">

        {filteredContacts.length === 0 ? (
          <div className="bg-white min-h-72 p-10 rounded-xl shadow-sm flex flex-col items-center justify-center text-center">
            <h3 className="text-xl font-semibold mb-2">
              {searchTerm ? "No matching contacts found" : "No contacts found"}
            </h3>
            <p className="text-gray-600">
              {searchTerm
                ? `No contacts match "${searchTerm}".`
                : "You haven't added any contacts yet."}
            </p>
            <button
              className="bg-blue-600 text-white px-5 py-2 rounded-lg mt-5"
              onClick={openAddContact}
            >
              Add your first contact
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredContacts.map((contact) => (
              <div key={contact._id} className="bg-white p-5 rounded-xl shadow-sm">
                <h3 className="text-lg font-semibold">{contact.name}</h3>
                <p className="text-gray-600">{contact.email}</p>
                <p className="text-gray-600">{contact.phone}</p>
                <p className="text-gray-600">{contact.category}</p>
                <p>{contact.favorite ? "⭐ Favorite" : "Not a favorite"}</p>
                <div className="flex gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => openEditContact(contact)}
                    className="flex items-center gap-1 px-3 py-2 rounded-lg border border-blue-500 text-blue-600 hover:bg-blue-50"
                  >
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(contact)}
                    disabled={deletingId === contact._id}
                    className="flex items-center gap-1 px-3 py-2 rounded-lg border border-red-500 text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                    {deletingId === contact._id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
      </div>
      {showAddContact && (
          <AddContact
          onCancel={closeAddContact}
          onContactSaved={handleContactSaved}
          contact={selectedContact}
          />
      )}
    </>
  )
}

export default App
